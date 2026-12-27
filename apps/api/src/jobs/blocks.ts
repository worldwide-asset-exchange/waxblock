import type { Server } from "socket.io";

import { logger } from "../server.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import { state } from "../state.js";
import type { DappActivity } from "../types/state.js";
import { formatUtcSecond } from "../utils/date.js";

const maxBlocks = 5;

const topFive = (counts: Map<string, number>): DappActivity[] =>
  [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, accounts: [name], count }));

export default function createBlocksJob(io: Pick<Server, "emit" | "to">) {
  const totals = new Map<string, number>();
  const counts = new Map<string, number>();
  let lastBlockId = 0;
  let timestamp: string | undefined;
  let transactions = 0;
  let completeStart = false;
  let running = false;

  return async () => {
    const head = state.cacheData.chainInfo?.head_block_num;
    if (running || head === undefined || head <= lastBlockId) return;

    running = true;
    try {
      const first = Math.max(lastBlockId + 1, head - maxBlocks + 1);
      // Fetch concurrently, but only advance through consecutive block numbers.
      const requests = Array.from({ length: head - first + 1 }, (_, i) =>
        BlockchainApiManager.getBlock(first + i).catch((err) => {
          logger.warn({ err, blockId: first + i }, "getBlock failed");
        }),
      );

      for (const request of requests) {
        const block = await request;
        if (!block) break;

        const second = formatUtcSecond(block.timestamp);
        if (block.block_num !== lastBlockId + 1) {
          // Startup or a gap beyond the catch-up window can begin mid-second.
          timestamp = undefined;
          completeStart = false;
        }
        if (second !== timestamp) {
          if (timestamp && completeStart) {
            io.emit("topPerSecondDapps", { timestamp, data: topFive(counts) });
            io.emit("txsPerSecond", { timestamp, data: transactions });
          }
          completeStart = timestamp !== undefined || block.block_num === 1;
          timestamp = second;
          transactions = 0;
          counts.clear();
        }

        transactions += block.transactions.length;
        for (const { trx } of block.transactions) {
          if (typeof trx !== "object") continue;
          for (const { account } of trx?.transaction?.actions ?? []) {
            counts.set(account, (counts.get(account) ?? 0) + 1);
            totals.set(account, (totals.get(account) ?? 0) + 1);
          }
        }
        lastBlockId = block.block_num;
        if (state.realtime) state.realtime.lastBlockAt = Date.now();
        io.to("transactions").emit("transactions", block.transactions);
      }
      state.topDapps = topFive(totals);
    } finally {
      running = false;
    }
  };
}
