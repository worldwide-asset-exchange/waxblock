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

  try {
    await act(async () => {
      root.render(
        <SocketContext.Provider value={socket}>
          <Explorer />
        </SocketContext.Provider>,
      );
    });
    const [chart] = Highcharts.charts.filter(Boolean);
    expect(chart.series).toHaveLength(5);

    const [updateChart] = socket.listeners("topPerSecondDapps");
    await act(async () => {
      updateChart({
        timestamp: new Date().toISOString().slice(0, -1),
        data: [{ name: "Example Dapp", count: 7 }],
      });
    });
    expect(chart.series[0].name).toBe("Example Dapp");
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
