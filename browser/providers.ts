import { expect, test as base } from "@playwright/test";

import type {
  HyperionTransactionResponse,
  WalletAccount,
  WalletBalance,
} from "../apps/web/src/app/types/blockchain";

export const transactionId = "0123456789abcdef".repeat(4);
const timestamp = "2026-01-15T12:00:00.000";
const now = new Date(timestamp + "Z");
const head = {
  chain_id: "1064487b3cd1a897ce03ae5b6a865651747e2e152090f99c1d19d44e01aea5a4",
  head_block_time: timestamp,
  head_block_num: 12350,
  last_irreversible_block_num: 12345,
  head_block_producer: "testguild",
};
const block = {
  block_num: 12345,
  id: "b".repeat(64),
  timestamp,
  producer: "testguild",
  transactions: [{ trx: transactionId, cpu_usage_us: 100, net_usage_words: 8 }],
};
export const transaction = {
  trx_id: transactionId,
  executed: true,
  actions: [
    {
      trx_id: transactionId,
      block_num: block.block_num,
      timestamp,
      action_ordinal: 1,
      creator_action_ordinal: 0,
      global_sequence: 123456,
      receipts: [{ receiver: "eosio.token", global_sequence: 123456 }],
      act: {
        account: "eosio.token",
        name: "transfer",
        authorization: [{ actor: "alice", permission: "active" }],
        data: {
          from: "alice",
          to: "bob",
          quantity: "1.00000001 WAX",
          memo: "Lunch",
        },
      },
    },
  ],
} satisfies HyperionTransactionResponse;
const balance: WalletBalance = {
  contract: "eosio.token",
  currency: "WAX",
  decimals: 8,
  amount: "42.12345678",
};
const account: WalletAccount["account"] = {
  account_name: "alice",
  created: "2024-01-01T00:00:00.000",
  core_liquid_balance: "42.12345678 WAX",
  ram_usage: 512,
  ram_quota: 2048,
};

const responses = new Map<string, unknown>([
  ["/v1/chain/get_info", head],
  ["/v1/chain/get_table_rows", { rows: [], more: false }],
  ["/v1/chain/get_table_by_scope", { rows: [{ scope: "alice" }] }],
  ["/v1/chain/get_account", account],
  ["/v1/chain/get_abi", { account_name: "alice" }],
  ["/v2/health", { health: [{ status: "OK" }] }],
  ["/v2/history/get_creator", { creator: "eosio" }],
  [
    "/v2/history/get_actions",
    { actions: transaction.actions, total: { value: 1 } },
  ],
  ["/health", { success: true }],
  ["/api/balances/wax/alice", { balances: [balance] }],
  ["/api/accinfo/wax/alice", { linkauth: [] }],
  ["/api/v3/simple/price", { wax: { usd: 0.05 } }],
  [
    "/api/v3/coins/wax/market_chart",
    {
      prices: Array.from({ length: 289 }, (_, i) => [
        now.getTime() - (288 - i) * 5 * 60_000,
        0.05,
      ]),
    },
  ],
  ["/api/v1/producers", { producers: [{ owner: "testguild", rank: 1 }] }],
  ["/api/v1/tokens", []],
  ["/v1/tokens/_list", []],
  ["/blocdraig/antelope-tokens/main/wax/tokens.json", []],
  ["/eoscafe/eos-airdrops/master/tokens.json", []],
]);

export const test = base.extend({
  page: async ({ page, context, baseURL }, use) => {
    const unexpected: string[] = [];
    context.on("weberror", (error) => unexpected.push(error.error().message));
    await page.clock.setFixedTime(now);
    await context.route("**/*", async (route, request) => {
      const { origin, hostname, pathname, searchParams } = new URL(
        request.url(),
      );
      if (origin === baseURL && request.method() === "GET")
        return route.continue();
      if (
        hostname === "www.googletagmanager.com" ||
        hostname === "fonts.googleapis.com"
      )
        return route.fulfill({ status: 204 });
      if (pathname === "/api/status") return route.fulfill({ body: "OK" });
      if (pathname === "/ipfs/bafkqaaa") return route.fulfill({ body: "" });
      if (
        pathname === "/v1/chain/get_block" &&
        Number(request.postDataJSON()?.block_num_or_id) === block.block_num
      )
        return route.fulfill({ json: block });
      if (
        pathname === "/v2/history/get_transaction" &&
        searchParams.get("id") === transactionId
      )
        return route.fulfill({ json: transaction });
      if (responses.has(pathname))
        return route.fulfill({ json: responses.get(pathname) });
      unexpected.push(request.method() + " " + request.url());
      await route.abort();
    });
    await context.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).pathname !== "/socket/") {
        unexpected.push(socket.url());
        return socket.close();
      }
      // Engine.IO open, then Socket.IO namespace connect and the initial snapshot.
      socket.send(
        '0{"sid":"fixture","upgrades":[],"pingInterval":5000,"pingTimeout":20000}',
      );
      socket.onMessage((message) => {
        if (message !== "40") return;
        socket.send('40{"sid":"fixture"}');
        // Keep the irreversible block stable while advancing the head before it expires.
        const snapshot = { ...head };
        const publish = () => {
          socket.send("42" + JSON.stringify(["chainInfo", snapshot]));
          socket.send('42["statistics",{"total_accounts":100000}]');
          snapshot.head_block_num++;
        };
        publish();
        const heartbeat = setInterval(() => {
          socket.send("2");
          publish();
        }, 5000);
        const stop = () => clearInterval(heartbeat);
        socket.onClose(stop);
        context.once("close", stop);
      });
    });
    await use(page);
    expect(unexpected, "Unhandled browser errors or provider requests").toEqual(
      [],
    );
  },
});
