import type { LocalStorage } from "node-persist";
import type { Server } from "socket.io";
import logger from "../config/logger.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import { state } from "../state.js";

export default async function (
  io: Pick<Server, "emit">,
  cacheStorage: Pick<LocalStorage, "setItem">,
) {
  try {
    const { cacheData } = state;

    let chainInfo = await BlockchainApiManager.getInfo().catch((err) => {
      logger.warn({ err }, "getInfo error");
      return undefined;
    });
    // get_info goes to a different provider each second (services/roundRobin.ts), and providers
    // differ by a few blocks. Never let the head move backwards: the block feed would re-read
    // blocks it already processed.
    const previous = cacheData.chainInfo;
    if (
      chainInfo &&
      previous &&
      Number(chainInfo.head_block_num) < Number(previous.head_block_num)
    ) {
      chainInfo = previous;
    }
    cacheData.chainInfo = chainInfo;

    cacheStorage
      .setItem("cacheData", cacheData)
      .catch((err) => logger.error({ err }, "chainInfo cacheData set error"));
    io.emit("chainInfo", chainInfo);
  } catch {}
}
