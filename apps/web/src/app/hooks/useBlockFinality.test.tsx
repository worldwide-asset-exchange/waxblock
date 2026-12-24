// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import config from "../config";
import useBlockFinality from "./useBlockFinality";

const first = "https://first.example";
const second = "https://second.example";
const originalEndpoint = config.endpoints.default;
const originalChain = config.chain_id;
const fetchMock = vi.fn<typeof fetch>();
const snapshot = (lib: unknown = 100) => ({
  chain_id: config.chain_id,
  head_block_num: 110,
  head_block_time: new Date().toISOString().slice(0, -1),
  last_irreversible_block_num: lib,
});
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

const Probe = ({ blocks }: { blocks: unknown[] }) => (
  <output>{useBlockFinality(blocks).join("|")}</output>
);

const advance = (ms: number) =>
  act(async () => vi.advanceTimersByTimeAsync(ms));
const render = async (blocks: unknown[], secondBlocks?: unknown[]) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe blocks={blocks} />
        {secondBlocks && <Probe blocks={secondBlocks} />}
      </QueryClientProvider>,
    ),
  );
  await advance(10);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("VITE_RPC_ENDPOINTS", `${first},${second}`);
  config.endpoints.default = first;
  localStorage.clear();
  vi.stubGlobal("fetch", fetchMock.mockReset());
  container = document.createElement("div");
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  config.endpoints.default = originalEndpoint;
  config.chain_id = originalChain;
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("shares the selected chain across rows and views, polling only until the highest block is final", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot("100")))
    .mockImplementation(async () => Response.json(snapshot(102)));
  await render([99, "100", 101, 101, undefined], [102]);
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0][0]).toBe(`${first}/v1/chain/get_info`);
  expect(container.querySelector("output")?.textContent).toBe(
    "Irreversible|Irreversible|Pending irreversibility|Pending irreversibility|Finality unavailable",
  );
  await advance(5_000);
  expect(container.textContent).not.toContain("Pending");
  await advance(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(container.querySelector("output:last-child")?.textContent).toBe(
    "Irreversible",
  );
});

test("skips empty history and invalid block numbers", async () => {
  await render([], [undefined, null, 0, -1, "bad", 1.5]);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain("Irreversible");
});

test("a delayed clock only invalidates pending heights", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({ ...snapshot(), head_block_time: "2020-01-01T00:00:00" }),
  );
  await render([100, 101]);
  expect(container.textContent).toBe("Irreversible|Finality unavailable");
});

test("checks a newly opened height immediately even when a cached head is fresh", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockImplementationOnce(() => new Promise(() => {}));
  await render([100]);
  const states: string[] = [];
  const observer = new MutationObserver(() =>
    states.push(container.textContent),
  );
  observer.observe(container, { subtree: true, characterData: true });
  await render([111]);
  observer.disconnect();
  expect(states[0]).toBe("Checking finality");
  expect(container.textContent).toBe("Finality unavailable");
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await advance(5_000);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(container.textContent).toBe("Finality unavailable");
});

test.each([
  { chain_id: "wrong" },
  { head_block_time: undefined },
  { head_block_time: "invalid" },
  { last_irreversible_block_num: 111 },
  { last_irreversible_block_num: null },
  { last_irreversible_block_num: "100x" },
])("does not infer finality from an unusable snapshot %j", async (fields) => {
  fetchMock.mockResolvedValueOnce(Response.json({ ...snapshot(), ...fields }));
  await render([100]);
  expect(container.textContent).toBe("Finality unavailable");
});

test("does not reuse results across networks or report a pending block ahead of the RPC head", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockResolvedValueOnce(Response.json(snapshot(99)));
  await render([100, 111]);
  expect(container.textContent).toBe("Irreversible|Finality unavailable");
  config.chain_id = "another-chain";
  await render([100]);
  expect(container.textContent).toBe("Finality unavailable");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("expires a pending observation when the next request stalls", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockImplementation(() => new Promise(() => {}));
  await render([101]);
  expect(container.textContent).toBe("Pending irreversibility");
  await advance(16_000);
  expect(container.textContent).toBe("Finality unavailable");
});

test("clears pending status on a failed refresh even with cached data", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  await render([101]);
  expect(container.textContent).toBe("Pending irreversibility");
  await advance(5_000);
  expect(container.textContent).toBe("Finality unavailable");
});

test("handles failover to an RPC without a LIB and recovers on a later response", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json(snapshot()))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(snapshot(null)))
    .mockResolvedValueOnce(Response.json(snapshot(null)))
    .mockImplementation(async () => Response.json(snapshot(101)));
  await render([101]);
  await advance(5_000);
  expect(config.endpoints.default).toBe(second);
  expect(container.textContent).toBe("Finality unavailable");
  await advance(15_000);
  expect(fetchMock.mock.lastCall?.[0]).toBe(`${second}/v1/chain/get_info`);
  expect(container.textContent).toBe("Irreversible");
});
