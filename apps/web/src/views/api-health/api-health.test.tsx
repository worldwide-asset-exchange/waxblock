// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";

import ApiHealth from "./api-health";

const endpoint = vi.hoisted(() => "http://localhost:8080");
vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/config", () => ({
  default: {
    api: {
      urls: [endpoint, endpoint, endpoint],
      path: "/api/v1",
    },
  },
}));

test("shows and checks each configured URL, including repeated entries", async () => {
  const report = {
    status: "ok",
    network: "mainnet",
    version: "1.5.4",
    commit: "123abcd",
    chain: { ok: true, provider: "internal.example", providers: 2 },
    caches: { producers: true, tokens: true },
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(report))
    .mockResolvedValueOnce(
      Response.json(
        {
          ...report,
          status: "unavailable",
          caches: { producers: true, tokens: false },
        },
        { status: 503 },
      ),
    )
    .mockRejectedValueOnce(new Error("Connection refused"));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const container = document.createElement("div");
  const root = createRoot(container);

  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <ApiHealth />
        </QueryClientProvider>,
      ),
    );
    await act(async () => vi.advanceTimersByTimeAsync(1));

    expect(fetch.mock.calls.map(([url]) => url)).toEqual(
      Array(3).fill(`${endpoint}/api/v1/health`),
    );
    expect(
      [...container.querySelectorAll(".api-health-url")].map(
        (url) => url.textContent,
      ),
    ).toEqual([endpoint, endpoint, endpoint]);
    const statuses = container.querySelectorAll('[role="status"]');
    expect([...statuses].map((status) => status.textContent)).toEqual([
      "Healthy",
      "Unavailable",
      "Health check failed",
    ]);
    const degraded = statuses[1].closest("section");
    expect(degraded?.textContent).toContain("Revision123abcd");
    expect(degraded?.textContent).toContain("Tokens cacheEmpty");
    expect(container.textContent).not.toContain("internal.example");
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
