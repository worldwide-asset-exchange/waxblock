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
    await act(async () => renderExplorer(false));
    const [updateChart] = socket.listeners("topPerSecondDapps");
    const timestamp = new Date().toISOString();
    await act(async () => {
      updateChart({
        timestamp: timestamp.slice(0, -1),
        data: [{ name: "Example Dapp", count: 7 }],
      });
    });
    expect(Highcharts.charts.filter(Boolean)).toHaveLength(0);

    await act(async () => renderExplorer(true));
    await act(async () => {
      await vi.waitFor(() =>
        expect(Highcharts.charts.filter(Boolean)).toHaveLength(1),
      );
    });
    const [chart] = Highcharts.charts.filter(Boolean);
    expect(chart.series).toHaveLength(5);
    expect(chart.series[0].data.slice(-1)[0]).toMatchObject({
      x: Date.parse(timestamp),
      y: 7,
    });

    await act(async () => {
      updateChart({
        timestamp: new Date().toISOString().slice(0, -1),
        data: [{ name: "Example Dapp", count: 8 }],
      });
    });
    expect(chart.series[0].name).toBe("Example Dapp");
    expect(chart.series[0].data.slice(-1)[0].y).toBe(8);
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
