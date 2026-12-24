// @vitest-environment happy-dom
import type { ChartRenderContext } from "@tanstack/charts";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { expect, test, vi } from "vitest";

import { SocketContext } from "../../../app/contexts/socket-context";
import { useNetworkActivity } from "../use-network-activity";
import Explorer from "./explorer";

const onRender = vi.fn<(context: ChartRenderContext) => void>();
vi.mock("@tanstack/charts/react", async (importOriginal) => {
  const { Chart } =
    await importOriginal<typeof import("@tanstack/charts/react")>();
  return {
    Chart: (props) => (
      <Chart
        {...props}
        onRender={(context) => {
          onRender(context);
          props.onRender(context);
        }}
      />
    ),
  };
});

const Activity = ({ showChart }: { showChart: boolean }) => (
  <Explorer activity={useNetworkActivity()} showChart={showChart} />
);

test("tracks contracts by name through rank changes, gaps, filters and switching to TPS", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const renderExplorer = (showChart: boolean) =>
    root.render(
      <SocketContext value={socket}>
        <Activity showChart={showChart} />
      </SocketContext>,
    );

  const animate = vi.spyOn(Element.prototype, "animate").mockImplementation(
    () =>
      ({
        cancel: vi.fn(),
        effect: { getComputedTiming: () => ({ progress: 0.5 }) },
      }) as unknown as Animation,
  );
  try {
    await act(async () => renderExplorer(false));
    const [contracts] = socket.listeners("topPerSecondDapps");
    const [tps] = socket.listeners("txsPerSecond");
    const chart = () => container.querySelector(".home-trend svg");
    const inspect = (key: string) => {
      chart().dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      return container.querySelector(".ts-chart-tooltip");
    };
    const points = () =>
      onRender.mock.lastCall[0].scene.points.filter(
        (point) =>
          point.markId === "trend" &&
          (point.datum as { value: number | null }).value != null,
      );
    const series = (name: string) => points().filter((p) => p.group === name);
    const filter = (name: string) =>
      container.querySelector<HTMLButtonElement>(
        `.home-contracts button[aria-label^="${name},"]`,
      );
    const [byContract, byTps] = container.querySelectorAll<HTMLButtonElement>(
      ".home-chart-modes button",
    );
    const start = Date.parse("2026-01-01T00:00:00Z");
    const samples = (name: string) =>
      series(name).map((p) => [(Number(p.xValue) - start) / 1000, p.yValue]);
    const timestamp = (second: number) =>
      new Date(start + second * 1000).toISOString();

    expect(container.querySelector(".react-loading-skeleton")).toBeTruthy();
    await act(async () => {
      contracts({ timestamp: timestamp(0), data: [] });
      tps({ data: null });
    });
    expect(container.textContent).toContain("No contract activity reported");
    expect(chart()).toBeNull();

    await act(async () => {
      for (let i = 0; i < 60; i++)
        tps({ timestamp: timestamp(i).slice(0, -1), data: i + 1 });
      contracts({
        timestamp: timestamp(1).slice(0, -1),
        data: ["c", "b", "a", "d", "e"].map((name, i) => ({
          name,
          count: i + 1,
        })),
      });
      contracts({
        timestamp: timestamp(2),
        data: [
          { name: "c", count: 8 },
          { name: "a", count: 4 },
        ],
      });
    });
    expect(chart()).toBeNull();
    await act(async () => renderExplorer(true));
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(chart()).toBeTruthy();
    expect(
      container.querySelector(".home-chart-heading").textContent,
    ).toContain("Last 30 seconds");
    expect(new Set(points().map(({ color }) => color)).size).toBe(5);
    const originalColor = series("a")[0].color;
    expect(samples("a")).toEqual([
      [1, 3],
      [2, 4],
    ]);
    const tooltip = inspect("End");
    expect(tooltip.textContent).toContain("00:00:02 UTC");
    expect(tooltip.textContent).toContain("4 actions/s");
    expect(tooltip.querySelectorAll(".ts-chart-tooltip__row")).toHaveLength(2);
    const fills = () =>
      Array.from(chart().querySelectorAll(".ts-chart__area path"), (path) =>
        path.getAttribute("fill"),
      );
    expect(new Set(fills())).toEqual(new Set(points().map((p) => p.color)));
    await act(async () => {
      filter("a").dispatchEvent(
        new PointerEvent("pointerover", {
          bubbles: true,
          pointerType: "mouse",
        }),
      );
    });
    expect(fills()).toContain(originalColor);
    expect(fills()).toContain(series("c")[0].color);
    expect(series("c")[0].color).toContain("color-mix");
    await act(async () => {
      filter("a").dispatchEvent(
        new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }),
      );
    });
    expect(fills()).toContain(series("c")[0].color);
    await act(async () => filter("a").click());
    expect(series("a")).toHaveLength(0);

    await act(async () => {
      contracts({
        timestamp: timestamp(3),
        data: [
          { name: "f", accounts: ["f"], count: 42 },
          { name: "f", count: 42 },
          { name: "c", count: "50" },
          { name: "g", count: 7 },
          { name: "h", count: 2 },
          { name: "invalid" },
          null,
        ],
      });
      contracts({ timestamp: timestamp(1), data: [] });
      contracts({});
      contracts({
        timestamp: timestamp(5),
        data: [
          { name: "a", count: 90 },
          { name: "h", count: 0 },
        ],
      });
    });
    expect(new Set(points().map((p) => p.group)).size).toBe(4);
    expect(series("a")).toHaveLength(0);
    expect(filter("a").getAttribute("aria-pressed")).toBe("false");
    expect(filter("a").children[2].textContent).toBe("90");
    expect(filter("a").querySelector("strong").textContent).toBe("97");
    expect(filter("a").textContent).toContain("44.5%");
    expect(filter("f").children[2].textContent).toBe("—");
    expect(filter("f").querySelector("strong").textContent).toBe("42");
    expect(samples("f")).toEqual([[3, 42]]);
    await act(async () => filter("a").click());
    expect(series("a")[0].color).toBe(originalColor);
    expect(samples("a")).toEqual([
      [1, 3],
      [2, 4],
      [5, 90],
    ]);
    expect(samples("c")).toEqual([
      [1, 1],
      [2, 8],
      [3, 50],
    ]);
    expect(
      chart().querySelectorAll(`path[stroke="${originalColor}"]`),
    ).toHaveLength(1);

    await act(async () => {
      tps({ timestamp: timestamp(61), data: 0 });
      tps({ timestamp: timestamp(61), data: 999 });
      tps({ timestamp: timestamp(58), data: 999 });
      byTps.click();
    });
    expect(new Set(points().map((p) => p.group))).toEqual(new Set(["Network"]));
    const network = samples("Network");
    expect(
      chart().querySelectorAll(".ts-chart__marks path[stroke]"),
    ).toHaveLength(1);
    const bounds = onRender.mock.lastCall[0].scene.chart;
    const trace = series("Network");
    expect(trace[0].x).toBeLessThan(bounds.x);
    expect(trace[trace.length - 1].x).toBeGreaterThan(bounds.x + bounds.width);
    expect(network.slice(-2)).toEqual([
      [59, 60],
      [61, 0],
    ]);
    expect(inspect("End").textContent).toContain("0 TPS");

    await act(async () => {
      contracts({ timestamp: timestamp(61), data: [{ name: "a", count: 1 }] });
      byContract.click();
    });
    expect(series("a")[0].color).toBe(originalColor);
    expect(samples("a")).toEqual([[61, 1]]);
    expect(filter("a").querySelector("strong").textContent).toBe("1");
    expect(filter("a").textContent).toContain("100%");
    animate.mockClear();
    const marks = chart().querySelector<SVGGElement>(".ts-chart__marks");
    const tick = chart().querySelector('[data-ts-key^="x-tick-label"]');

    await act(async () =>
      contracts({
        timestamp: timestamp(62),
        data: ["k", "l", "m", "n", "o"].map((name) => ({ name, count: 98 })),
      }),
    );
    expect(chart().getAttribute("style")).toContain("overflow: hidden");
    const clip = marks.querySelector("clipPath rect");
    expect(marks.getAttribute("clip-path")).toBeTruthy();
    expect(animate.mock.contexts).not.toContain(marks);
    const line = marks.querySelector(".ts-chart__line");
    const [frames] = animate.mock.calls[animate.mock.contexts.indexOf(line)];
    const plot = onRender.mock.lastCall[0].scene.chart;
    expect(Number(clip.getAttribute("x"))).toBeCloseTo(plot.x);
    expect(Number(clip.getAttribute("width"))).toBeCloseTo(plot.width);
    const offset = parseFloat((frames as Keyframe[])[0].translate as string);
    expect(series("k")[0].x).toBeGreaterThan(plot.x + plot.width);
    expect(offset).toBeCloseTo(plot.width / 30);
    expect(animate.mock.contexts).toContain(tick);
    expect(filter("a")).toBeNull();
    animate.mockClear();
    await act(async () =>
      contracts({ timestamp: timestamp(63), data: [{ name: "a", count: 99 }] }),
    );
    expect(animate.mock.contexts).not.toContain(marks);
    expect(series("a")[0].color).toBe(originalColor);
    expect(filter("a").textContent).toContain("16.9%");
    expect(samples("a")).toEqual([
      [61, 1],
      [63, 99],
    ]);
    await act(async () =>
      contracts({
        timestamp: timestamp(123),
        data: [{ name: "new", count: 2 }],
      }),
    );
    expect(points().map((p) => p.group)).toEqual(["new"]);
    expect(filter("a")).toBeNull();
    await act(async () => filter("new").click());
    expect(chart()).toBeNull();
    expect(container.textContent).toContain("Select a contract");
    await act(async () => filter("new").click());
    expect(chart()).toBeTruthy();
    await act(async () => {
      socket
        .listeners("disconnect")
        .forEach((listener) => listener("transport close"));
      socket.listeners("connect").forEach((listener) => listener());
      contracts({
        timestamp: timestamp(1),
        data: [{ name: "first", count: 0 }],
      });
    });
    expect(samples("first")).toEqual([[1, 0]]);
    expect(filter("first").children[2].textContent).toBe("0");
    expect(chart().outerHTML).not.toMatch(/NaN|Infinity/);
    expect(inspect("End").textContent).toContain("0 actions/s");
  } finally {
    await act(async () => root.unmount());
    socket.off();
    container.remove();
    animate.mockRestore();
    vi.unstubAllGlobals();
  }
});
