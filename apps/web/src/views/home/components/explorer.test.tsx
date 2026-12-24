// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { expect, test, vi } from "vitest";
import { SocketContext } from "../../../app/contexts/socket-context";
import { Highcharts } from "../../../app/utilities/highcharts";
import Explorer from "./explorer";

test("updates the mounted chart from the socket and toggles series visibility", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const socket = io({ autoConnect: false });
  socket.connected = true;

  const renderExplorer = (showChart: boolean) =>
    root.render(
      <SocketContext.Provider value={socket}>
        <Explorer showChart={showChart} />
      </SocketContext.Provider>,
    );

  try {
    await act(async () => renderExplorer(true));
    const [updateChart] = socket.listeners("topPerSecondDapps");
    const start = Date.now() - 14_000;
    expect(container.querySelector(".react-loading-skeleton")).toBeTruthy();
    await act(async () => {
      updateChart({
        timestamp: new Date(start - 1_000).toISOString().slice(0, -1),
        data: [],
      });
    });
    expect(Highcharts.charts.filter(Boolean)).toHaveLength(0);
    expect(container.querySelector(".react-loading-skeleton")).toBeTruthy();

    await act(async () => renderExplorer(false));
    const bufferedPoints = Array.from({ length: 10 }, (_, index) => ({
      x: start + index * 1_000,
      y: index + 1,
    }));
    await act(async () => {
      for (const { x, y } of bufferedPoints) {
        updateChart({
          timestamp: new Date(x).toISOString().slice(0, -1),
          data: [{ name: "Example Dapp", count: y }],
        });
      }
    });
    expect(Highcharts.charts.filter(Boolean)).toHaveLength(0);

    await act(async () => renderExplorer(true));
    await act(async () => {
      await vi.waitFor(() =>
        expect(Highcharts.charts.filter(Boolean)).toHaveLength(1),
      );
    });
    const [chart] = Highcharts.charts.filter(Boolean);
    expect(container.querySelector(".react-loading-skeleton")).toBeNull();
    expect(chart.series).toHaveLength(5);
    const points = () => chart.series[0].data.map(({ x, y }) => ({ x, y }));
    expect(points()).toEqual(bufferedPoints);

    const latestPoint = { x: start + 10_000, y: 11 };
    await act(async () => {
      updateChart({
        timestamp: new Date(latestPoint.x).toISOString().slice(0, -1),
        data: [{ name: "Example Dapp", count: latestPoint.y }],
      });
    });
    expect(chart.series[0].name).toBe("Example Dapp");
    expect(points()).toEqual([...bufferedPoints.slice(1), latestPoint]);
    const filter = container.querySelector<HTMLAnchorElement>(".filters a");
    expect(filter.textContent).toContain("Example Dapp");

    await act(async () => filter.click());
    expect(chart.series[0].visible).toBe(false);
  } finally {
    await act(async () => root.unmount());
    socket.off();
    container.remove();
    vi.unstubAllGlobals();
  }
});
