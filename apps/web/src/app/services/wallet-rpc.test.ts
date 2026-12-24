import { APIClient, PackedTransaction, Serializer } from "@wharfkit/antelope";
import { afterEach, expect, test, vi } from "vitest";

import { fetchWalletRpc } from "./wallet-rpc";

afterEach(() => vi.unstubAllGlobals());

test("broadcasts through the legacy endpoint without resubmitting the transaction", async () => {
  const endpoint = "https://chain.example";
  const fetchRpc = vi.fn(async (url: string) =>
    url === `${endpoint}/v1/chain/send_transaction`
      ? Response.json({ transaction_id: "abc", processed: {} })
      : Response.json({}, { status: 403 }),
  );
  vi.stubGlobal("fetch", fetchRpc);
  const client = new APIClient({ url: endpoint, fetch: fetchWalletRpc });
  const transaction = PackedTransaction.from({
    packed_trx: "00AB",
  });

  await expect(
    client.v1.chain.send_transaction2(transaction),
  ).resolves.toMatchObject({
    transaction_id: "abc",
  });
  expect(fetchRpc).toHaveBeenCalledExactlyOnceWith(
    `${endpoint}/v1/chain/send_transaction`,
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(Serializer.objectify(transaction)),
    }),
  );
});

test("rejects malformed transaction payloads before broadcasting", async () => {
  const rpc = vi.fn();
  vi.stubGlobal("fetch", rpc);
  await expect(
    fetchWalletRpc("https://chain.example/v1/chain/send_transaction2", {
      body: "{",
    }),
  ).rejects.toThrow(SyntaxError);
  expect(rpc).not.toHaveBeenCalled();
});
