import { afterEach, expect, it, vi } from "vitest";

import createBlocksJob from "../src/jobs/blocks.js";
import blockchain from "../src/services/blockchainApiManager.js";
import { state } from "../src/state.js";
import type { ChainBlock } from "../src/types/chain.js";

vi.mock("../src/server.js", () => ({ logger: { warn: vi.fn() } }));

const block = (id: number): ChainBlock => ({
  block_num: id,
  timestamp:
    "2026-01-01T00:00:" +
    String(Math.floor(id / 2)).padStart(2, "0") +
    (id % 2 ? ".500" : ".000"),
  producer: "producer",
  transactions: [
    {
      cpu_usage_us: 1,
      net_usage_words: 1,
      trx: { transaction: { actions: [{ account: "example" }] } },
    },
  ],
});

const setup = () => {
  const io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };
  const getBlock = vi
    .spyOn(blockchain, "getBlock")
    .mockImplementation(async (id) => block(Number(id)));
  const poll = createBlocksJob(io);
  const advance = (head: number) => {
    state.cacheData.chainInfo = {
      head_block_num: head,
      head_block_time: block(head).timestamp,
    };
    return poll();
  };
  return { io, getBlock, advance };
};

afterEach(() => {
  vi.restoreAllMocks();
  delete state.cacheData.chainInfo;
  delete state.realtime;
  state.topDapps = [];
});

it("updates feed health only when block processing advances", async () => {
  const { advance } = setup();
  state.realtime = { startedAt: Date.now() };
  await advance(9);
  expect(state.realtime.lastBlockAt).toEqual(expect.any(Number));
  state.realtime.lastBlockAt = 1;
  await advance(9);
  expect(state.realtime.lastBlockAt).toBe(1);
});

it("publishes complete seconds in order, ignoring overlapping polls and repeated heads", async () => {
  const { io, getBlock, advance } = setup();
  let resolve!: (block: ChainBlock) => void;
  getBlock.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const pending = advance(9);
  await advance(9);
  expect(getBlock).toHaveBeenCalledTimes(5);
  expect(io.emit).not.toHaveBeenCalled();
  resolve(block(5));
  await pending;
  const timestamp = "2026-01-01T00:00:03";
  expect(io.emit.mock.calls).toEqual([
    [
      "topPerSecondDapps",
      {
        timestamp,
        data: [{ name: "example", accounts: ["example"], count: 2 }],
      },
    ],
    ["txsPerSecond", { timestamp, data: 2 }],
  ]);
  await advance(9);
  expect(getBlock).toHaveBeenCalledTimes(5);
  await advance(10);
  expect(io.emit).toHaveBeenLastCalledWith("txsPerSecond", {
    timestamp: "2026-01-01T00:00:04",
    data: 2,
  });
  expect(state.topDapps[0].count).toBe(6);
});

it("retries a missing block before publishing its second and drops partial seconds after a long gap", async () => {
  const { io, getBlock, advance } = setup();
  getBlock
    .mockResolvedValueOnce(block(5))
    .mockResolvedValueOnce(block(6))
    .mockRejectedValueOnce(new Error("unavailable"));
  await advance(9);
  expect(io.emit).not.toHaveBeenCalled();
  await advance(10);
  expect(getBlock).toHaveBeenNthCalledWith(6, 7);
  expect(io.emit).toHaveBeenCalledTimes(4);
  io.emit.mockClear();
  await advance(19);
  expect(io.emit).toHaveBeenCalledTimes(2);
  expect(io.emit).toHaveBeenLastCalledWith("txsPerSecond", {
    timestamp: "2026-01-01T00:00:08",
    data: 2,
  });
});
