// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ABI, Serializer, Transaction } from "@wharfkit/antelope";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import type { HyperionAction } from "../../app/types/blockchain";
import Explorer from "./explorer";
import Msig from "./msig";

vi.mock("react-helmet-async", () => ({ Helmet: () => null }));
vi.mock("../../app/services/blockchainApiManager", () => ({
  default: {
    getTableRows: vi.fn(),
    getTableByScope: vi.fn(),
    getV2Actions: vi.fn(),
  },
}));

const getTableRows = vi.mocked(BlockchainApiManager.getTableRows);
const getScopes = vi.mocked(BlockchainApiManager.getTableByScope);
const getActions = vi.mocked(BlockchainApiManager.getV2Actions);
const submitTransaction = vi.fn<WalletContextType["submitTransaction"]>();
const setMultisig = vi.fn<WalletContextType["setMultisig"]>();
const action = {
  account: "example",
  name: "sample",
  authorization: [{ actor: "alice", permission: "active" }],
  data: "2A",
};
const proposal = {
  proposal_name: "sample",
  packed_transaction: Serializer.encode({
    object: Transaction.from({
      expiration: "2025-01-01T03:00:00",
      ref_block_num: 1,
      ref_block_prefix: 0,
      actions: [action],
    }),
  }).hexString,
};
const approvals = {
  proposal_name: "sample",
  provided_approvals: [{ level: { actor: "bob", permission: "owner" } }],
  requested_approvals: [{ level: { actor: "alice", permission: "active" } }],
};
let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  getActions.mockResolvedValue({ actions: [] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("ABI unavailable")),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5);
  });
}

async function mount(path: string) {
  const wallet = {
    session: { actor: "alice", permission: "active" },
    networkEndpoints: { rpcEndpoint: "https://chain.example" },
    submitTransaction,
    setMultisig,
  } as unknown as WalletContextType;
  await act(async () =>
    root.render(
      <WalletContext value={wallet}>
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/msig/:scope?" element={<Explorer />} />
              <Route path="/msig/:scope/:name" element={<Msig />} />
              <Route path="/wallet/msig" element={<span>Wallet draft</span>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </WalletContext>,
    ),
  );
  await flush();
}

async function click(text: string) {
  const element = Array.from(
    container.querySelectorAll<HTMLElement>("button,a"),
  ).find((node) => node.textContent === text);
  await act(async () => element.click());
  await flush();
}

test("distinguishes numeric account names from uint64 proposal cursors and stops at a repeated cursor", async () => {
  const scope = "111111111111";
  const encodedScope = "595056260442243600";
  const cursor = "10044310145023868928";
  getScopes.mockImplementation(async ({ lower_bound }) =>
    lower_bound
      ? { rows: [{ scope, count: 2 }], more: "" }
      : { rows: [{ scope: "..bob", count: 1 }], more: scope },
  );
  getTableRows.mockImplementation(async ({ lower_bound }) => ({
    rows: [{ ...proposal, proposal_name: lower_bound ? "second" : "first" }],
    more: true,
    next_key: cursor,
  }));
  await mount("/msig");
  expect(container.querySelector('a[href="/msig/..bob"]')).toBeTruthy();
  expect(getTableRows).not.toHaveBeenCalled();
  await click("Next page");
  expect(getScopes.mock.lastCall[0]).toMatchObject({
    code: "eosio.msig",
    table: "proposal",
    limit: 20,
    lower_bound: encodedScope,
  });
  await click("Show Proposals");
  expect(
    container.querySelector('a[href="/msig/111111111111/first"]'),
  ).toBeTruthy();
  await click("Next page");
  expect(getTableRows.mock.lastCall[0]).toMatchObject({
    scope: encodedScope,
    key_type: "i64",
    lower_bound: cursor,
    limit: 20,
  });
  expect(
    container.querySelector('a[href="/msig/111111111111/second"]'),
  ).toBeTruthy();
  expect(container.textContent).toContain("Results are incomplete");
  expect(container.textContent).not.toContain("Next page");
  await click("Previous page");
  getTableRows.mockClear();
  await click("first");
  expect(getTableRows.mock.calls.map(([params]) => params.scope)).toEqual([
    encodedScope,
    encodedScope,
  ]);
  expect(fetch).not.toHaveBeenCalled();
});

test("name search caps fan-out and keeps exact matches when part of the page fails", async () => {
  getScopes.mockResolvedValue({
    rows: Array.from("abcdefghijk", (scope) => ({ scope, count: 1 })),
    more: "l",
  });
  getTableRows.mockImplementation(async ({ scope }) => {
    if (scope === "a") throw new Error("Unavailable");
    return {
      rows: [{ ...proposal, proposal_name: scope === "b" ? "sample" : "test" }],
    };
  });
  await mount("/msig?name=sample");
  expect(getTableRows).toHaveBeenCalledTimes(8);
  expect(container.textContent).toContain("Checked 7 proposers");
  expect(container.textContent).toContain("Results are incomplete");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(container.querySelector('a[href="/msig/b/sample"]')).toBeTruthy();
  expect(submitTransaction).not.toHaveBeenCalled();
});

test("distinguishes a broken page from an empty result and retries without guessing a cursor", async () => {
  getTableRows
    .mockResolvedValueOnce({ rows: [], more: true })
    .mockResolvedValueOnce({ rows: [], more: false });
  await mount("/msig/alice");
  expect(container.textContent).toContain("Results are incomplete");
  expect(container.textContent).not.toContain("No proposals");
  expect(container.textContent).not.toContain("Next page");
  await click("Retry");
  expect(container.textContent).toContain("No proposals found for alice");
});

test("validates the search before opening the exact proposal and rejects neighboring rows", async () => {
  getScopes.mockResolvedValue({ rows: [] });
  getTableRows.mockImplementation(async ({ table }) => ({
    rows: [table === "proposal" ? proposal : approvals],
  }));
  await mount("/msig");
  expect(container.textContent).toContain("No proposers");
  const proposer =
    container.querySelector<HTMLInputElement>('[name="proposer"]');
  proposer.value = "alice0";
  await click("Search");
  expect(container.textContent).toContain("valid WAX name");
  expect(getTableRows).not.toHaveBeenCalled();
  proposer.value = " Alice ";
  container.querySelector<HTMLInputElement>('[name="proposal"]').value =
    "other";
  await click("Search");
  expect(getTableRows).toHaveBeenCalledTimes(2);
  for (const [params] of getTableRows.mock.calls) {
    expect(params).toMatchObject({
      scope: "alice",
      lower_bound: "other",
      upper_bound: "other",
      key_type: "name",
      limit: 1,
    });
  }
  expect(container.textContent).toContain(
    "Proposal other by alice was not found",
  );
  expect(container.textContent).not.toContain("bob@owner");
  expect(container.textContent).not.toContain("Wallet actions");
  expect(fetch).not.toHaveBeenCalled();
});

function closeEvent(
  action: "exec" | "cancel",
  block: number,
  name = "sample",
): HyperionAction {
  return {
    block_num: block,
    trx_id: block.toString(16).padStart(64, "0"),
    "@timestamp": "2026-01-15T12:00:00.000",
    act: {
      account: "eosio.msig",
      name: action,
      data: {
        proposer: "alice",
        proposal_name: name,
        ...(action === "exec" ? { executer: "bob" } : { canceler: "carol" }),
      },
    },
  };
}

test("checks both closing actions for a missing proposal and preserves reused names without enabling wallet actions", async () => {
  getTableRows.mockResolvedValue({ rows: [] });
  const executed = closeEvent("exec", 10);
  const cancelled = closeEvent("cancel", 8);
  getActions.mockResolvedValue({
    actions: [executed, closeEvent("exec", 9, "other"), cancelled],
  });
  await mount("/msig/alice/sample");
  await flush();
  expect(getActions).toHaveBeenCalledWith(
    undefined,
    expect.objectContaining({
      filter: "eosio.msig:exec,eosio.msig:cancel",
      "account_ram_deltas.account": "alice",
      limit: 101,
    }),
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
  const rows = container.querySelectorAll("tbody tr");
  expect(rows).toHaveLength(2);
  expect(rows[0].textContent).toContain("Executed");
  expect(rows[0].querySelector('a[href="/account/bob"]')).toBeTruthy();
  expect(rows[1].textContent).toContain("Cancelled");
  expect(rows[1].querySelector('a[href="/account/carol"]')).toBeTruthy();
  expect(
    rows[1].querySelector('a[href="/transaction/' + cancelled.trx_id + '"]'),
  ).toBeTruthy();
  expect(rows[1].querySelector("time").dateTime).toBe(
    "2026-01-15T12:00:00.000Z",
  );
  expect(container.textContent).not.toContain("Wallet actions");
  expect(container.textContent).not.toContain("Provided approvals");
  expect(submitTransaction).not.toHaveBeenCalled();
});

const originalRequest = {
  ...closeEvent("exec", 7),
  global_sequence: 70,
  act: {
    account: "eosio.msig",
    name: "propose",
    data: {
      proposer: "alice",
      proposal_name: "sample",
      requested: [{ actor: "dave", permission: "active" }],
      trx: {
        ref_block_num: 0,
        ref_block_prefix: 0,
        expiration: "2026-01-16T12:00:00.000",
        actions: [action],
      },
    },
  },
} satisfies HyperionAction;

test("historical links match the exact closing event and nearest proposal without consulting live tables", async () => {
  const close = { ...closeEvent("exec", 10), global_sequence: 100 };
  getActions.mockResolvedValue({
    actions: [
      { ...closeEvent("cancel", 10), global_sequence: 101 },
      close,
      originalRequest,
    ],
  });
  await mount("/msig/alice/sample?event=10-100");
  expect(getActions.mock.lastCall[1]).toMatchObject({
    before: 10,
    limit: 100,
    filter: "eosio.msig:propose,eosio.msig:exec,eosio.msig:cancel",
  });
  expect(container.textContent).toContain("Executed");
  expect(container.textContent).toContain("dave@active");
  expect(container.textContent).toContain("Jan 16, 2026");
  expect(container.textContent).toContain("Final approvals are unavailable");
  expect(
    container.querySelector(
      'a[href="/transaction/' + originalRequest.trx_id + '"]',
    ),
  ).toBeTruthy();
  expect(container.textContent).not.toContain("Wallet actions");
  expect(getTableRows).not.toHaveBeenCalled();
});

test("stops before an earlier close when the matching request is missing", async () => {
  getActions.mockResolvedValue({
    actions: [
      { ...closeEvent("cancel", 10), global_sequence: 100 },
      { ...closeEvent("exec", 9), global_sequence: 90 },
      originalRequest,
    ],
  });
  await mount("/msig/alice/sample?event=10-100");
  expect(container.textContent).toContain("Cancelled");
  expect(container.textContent).toContain("No matching proposal request");
  expect(container.textContent).not.toContain("dave@active");
  expect(getTableRows).not.toHaveBeenCalled();
});

test("pages from the last block without skipping other actions in the same block", async () => {
  const actions = Array.from({ length: 21 }, (_, index) => ({
    ...closeEvent("exec", Math.max(42 - index, 24)),
    action_ordinal: index + 1,
  }));
  getActions
    .mockResolvedValueOnce({ actions })
    .mockResolvedValueOnce({ actions: actions.slice(20) });
  await mount("/msig/alice?status=executed");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(20);
  await click("Next page");
  expect(getActions.mock.lastCall[1]).toMatchObject({
    before: 24,
    skip: 2,
    filter: "eosio.msig:exec",
    limit: 21,
  });
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(container.textContent).not.toContain("Next page");
  expect(getTableRows).not.toHaveBeenCalled();
});

test("rejects unrelated or failed closes and distinguishes incomplete history from unavailable and empty pages", async () => {
  const valid = closeEvent("cancel", 10);
  getActions
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce({
      actions: [
        valid,
        valid,
        closeEvent("exec", 10),
        { ...valid, act: { ...valid.act, account: "other" } },
        {
          ...valid,
          act: { ...valid.act, data: { ...valid.act.data, proposer: "eve" } },
        },
        { ...valid, executed: false },
        { ...valid, status: "hard_fail" },
        { ...valid, trx_id: "bad" },
      ],
    });
  await mount("/msig/alice?status=cancelled&name=sample");
  expect(container.textContent).toContain("Unable to load proposals");
  await click("Retry");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(container.textContent).toContain("Results are incomplete");
  // Older executions could change RAM for both the proposer and executor.
  const executed = closeEvent("exec", 9);
  getActions.mockResolvedValueOnce({
    actions: [
      {
        ...executed,
        act: {
          ...executed.act,
          data: { proposer: "eve", proposal_name: "sample", executer: "alice" },
        },
      },
    ],
  });
  await click("Executed");
  expect(getActions.mock.lastCall[1]).toMatchObject({
    filter: "eosio.msig:exec",
    "account_ram_deltas.account": "alice",
  });
  expect(container.textContent).toContain("No matching proposals on this page");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(getTableRows).not.toHaveBeenCalled();
});

test("preserves expiry and raw actions when approvals are missing and the ABI provider fails", async () => {
  getTableRows.mockImplementation(async ({ table }) => ({
    rows: table === "proposal" ? [proposal] : [],
  }));
  await mount("/msig/alice/sample");
  expect(getActions).not.toHaveBeenCalled();
  expect(container.textContent).toContain(
    "Unable to load the proposal approvals",
  );
  expect(container.textContent).toContain("Unable to decode");
  expect(container.textContent).not.toContain("was not found");
  expect(container.querySelector("time")?.dateTime).toBe(
    "2025-01-01T03:00:00.000Z",
  );
  expect(container.textContent).toContain("Expired");
  expect(container.textContent).toContain("example");
  expect(container.textContent).not.toContain("Wallet actions");
});

test("distinguishes approval lists independently of timestamps, decodes actions and retains wallet payloads", async () => {
  const abi = ABI.from({
    actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    structs: [
      { name: "sample", base: "", fields: [{ name: "value", type: "uint8" }] },
    ],
  });
  vi.mocked(fetch).mockResolvedValue(
    Response.json({
      account_name: "example",
      code_hash: "00".repeat(32),
      abi_hash: "00".repeat(32),
      abi: Buffer.from(Serializer.encode({ object: abi }).array).toString(
        "base64",
      ),
    }),
  );
  getTableRows.mockImplementation(async ({ table }) => ({
    rows: [table === "proposal" ? proposal : approvals],
  }));
  await mount("/msig/alice/sample");
  expect(container.textContent).toContain("Provided approvalsbob@owner");
  expect(container.textContent).toContain("Requested approvalsalice@active");
  expect(container.textContent).toContain("authorized to execute");
  expect(container.textContent).toContain("example::sample");
  expect(container.textContent).toContain("42");
  expect(submitTransaction).not.toHaveBeenCalled();
  await click("Approve");
  await click("Execute");
  await click("Cancel");
  const identity = { proposer: "alice", proposal_name: "sample" };
  expect(submitTransaction.mock.calls.map(([tx]) => tx.actions[0])).toEqual([
    {
      account: "eosio.msig",
      name: "approve",
      data: { ...identity, level: { actor: "alice", permission: "active" } },
    },
    {
      account: "eosio.msig",
      name: "exec",
      data: { ...identity, executer: "alice" },
    },
    {
      account: "eosio.msig",
      name: "cancel",
      data: { ...identity, canceler: "alice" },
    },
  ]);
  await click("Copy");
  expect(container.textContent).toContain("Wallet draft");
  const update = setMultisig.mock.calls[0][0];
  if (typeof update !== "function") throw new Error("Expected a wallet update");
  expect(update({ mode: false, walletTransaction: null })).toEqual({
    mode: true,
    walletTransaction: {
      type: "msig",
      requested_approvals: [
        ...approvals.provided_approvals,
        ...approvals.requested_approvals,
      ],
      actions: [{ ...action, data: { value: 42 } }],
    },
  });
});

test("offers a retry when the approvals and proposal RPC calls both fail", async () => {
  getTableRows.mockRejectedValue(new Error("RPC unavailable"));
  await mount("/msig/alice/sample");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    "Unable to load this proposal.",
  );
  getTableRows.mockResolvedValue({ rows: [] });
  await click("Retry");
  expect(
    getTableRows.mock.calls.map(([params]) => params.table).sort(),
  ).toEqual(["approvals2", "approvals2", "proposal", "proposal"]);
  expect(container.textContent).toContain("was not found");
});
