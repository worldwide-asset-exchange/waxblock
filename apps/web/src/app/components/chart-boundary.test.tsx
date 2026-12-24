// @vitest-environment happy-dom
import { act, lazy } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";

import ChartBoundary from "./chart-boundary";

test("keeps surrounding content when the chart chunk fails to load", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container, { onCaughtError: () => {} });
  const FailedChart = lazy(() =>
    Promise.reject(new Error("Chunk unavailable")),
  );

  try {
    await act(async () => {
      root.render(
        <>
          <h2>Latest Activity</h2>
          <ChartBoundary loading={null}>
            <FailedChart />
          </ChartBoundary>
        </>,
      );
    });

    expect(container.querySelector("h2")?.textContent).toBe("Latest Activity");
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "Chart unavailable",
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
