import type { Server as HttpServer } from "node:http";
import type { LocalStorage } from "node-persist";
import type { Server as SocketServer } from "socket.io";
import type producerHelper from "../helpers/producer.js";
import type tokenHelper from "../helpers/token.js";
import type { ChainInfo } from "./chain.js";

type ProducerData = Awaited<
  ReturnType<typeof producerHelper.generateProducersRank>
>;

export interface CacheData {
  chainInfo?: ChainInfo;
  statistics: {
    token_price: number;
    market_data: Awaited<ReturnType<typeof tokenHelper.getMarketData>>;
    total_accounts: number;
    total_accounts_change: number;
    total_transactions: number;
    daily_active_users: number;
    total_ram: number | string;
    cpu_limit: number | string;
    atomicassets: {
      assets_count: number;
      assets_count_timestamp: number | string | null;
      transfers_24h: number | string;
      transfers_24h_updated_at?: number;
    };
  };
  producers: ProducerData["producers"];
  producer_metadata: Omit<ProducerData, "producers">;
  proxies: unknown[];
  tokens: Awaited<ReturnType<typeof tokenHelper.generateTokensRank>>;
}

export interface DappActivity {
  name: string;
  accounts: string[];
  count: number;
}

export interface ApiState {
  server: HttpServer;
  io: SocketServer;
  cacheStorage: LocalStorage;
  cacheData: CacheData;
  topDapps?: DappActivity[];
  topPerSecondDapps?: Record<string, DappActivity[]>;
  txsPerSecond?: Record<string, number>;
}
