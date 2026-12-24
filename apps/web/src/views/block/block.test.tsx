// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test, vi } from "vitest";

import Block from "./block";

vi.mock("../../app/services/blockchainApiManager", () => ({
  default: { getInfo: async () => null },
}));

const block = {
  id: "abc",
  block_num: 42,
  timestamp: "2026-01-01T00:00:00.000",
  producer: "example",
  transactions: [{ trx: "1234567890" }],
};

test("deep-links to the original JSON and follows history without losing network parameters", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["block", "42"], block);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const router = createMemoryRouter(
    [{ path: "/block/:id", element: <Block /> }],
    { initialEntries: ["/block/42?nodeUrl=local#raw"] },
  );
  const selected = () =>
    container.querySelector('[role="tab"][aria-selected="true"]');
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      ),
    );
    expect(selected()?.textContent).toBe("Raw");
    expect(JSON.parse(container.querySelector("pre")!.textContent!)).toEqual(
      block,
    );
    expect(container.querySelector("table")).toBeNull();
    const [transactions, raw] =
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    await act(async () => {
      raw.focus();
      raw.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(transactions);
    await act(async () => transactions.click());
    expect(router.state.location).toMatchObject({
      pathname: "/block/42",
      search: "?nodeUrl=local",
      hash: "#transactions",
    });
    expect(selected()).toBe(transactions);
    expect(
      container.querySelector('a[href="/transaction/1234567890"]'),
    ).not.toBeNull();
    await act(async () => router.navigate(-1));
    expect(selected()).toBe(raw);
    expect(container.querySelector("pre")).not.toBeNull();
    await act(async () => router.navigate("/block/42#unknown"));
    expect(selected()).toBe(transactions);
    await act(async () => raw.click());
    expect(router.state.location.hash).toBe("#raw");
    expect(selected()).toBe(raw);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    router.dispose();
    client.clear();
    vi.unstubAllGlobals();
  }
});
