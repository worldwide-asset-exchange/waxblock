// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import Home from "./home";

const loadExplorer = vi.hoisted(() => vi.fn());

vi.mock("../../app/utilities/highcharts", () => {
  loadExplorer();
  return {
    Chart: () => <div role="img" aria-label="Live transactions" />,
  };
});
vi.mock("./components/latest-activity", () => ({ default: () => null }));
vi.mock("./components/recent-activity", () => ({ default: () => null }));
vi.mock("../../app/services/blockchainApiManager", () => ({ default: {} }));
vi.mock("../../app/config", () => ({ default: { network_type: "mainnet" } }));
vi.mock("../../app/contexts/socket-provider", () => ({
  SocketContextProvider: ({ children }: { children: ReactNode }) => children,
}));

test("loads the live chart when its section approaches the viewport", async () => {
  let reportIntersection: IntersectionObserverCallback;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        reportIntersection = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);

  try {
    await act(async () => root.render(<Home />));
    expect(observe).toHaveBeenCalledOnce();
    expect(loadExplorer).not.toHaveBeenCalled();

    await act(async () => {
      reportIntersection(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        null,
      );
    });
    await act(async () => {
      await vi.waitFor(() => expect(loadExplorer).toHaveBeenCalledOnce());
    });
    expect(
      container.querySelector('[aria-label="Live transactions"]'),
    ).not.toBeNull();
    expect(disconnect).toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
