import type { ApiState } from "./types/state.js";

export const state: ApiState = {
  cacheData: {
    statistics: {
      token_price: 0,
      market_data: null,
      total_accounts: 0,
      total_accounts_change: 0,
      total_transactions: 0,
      daily_active_users: 0,
      total_ram: 0,
      cpu_limit: 0,
      atomicassets: {
        assets_count: 0,
        assets_count_timestamp: null,
        transfers_24h: 0,
      },
    },
    producers: [],
    producer_metadata: {
      active_producer_count: 21,
      num_standby_slots: 0,
      weighted_voting_enabled: false,
      guilds_contract: "guilds.oig",
      bp_score_scaling_factor: 1000,
    },
    proxies: [],
    tokens: [],
  },
  topDapps: [],
  topPerSecondDapps: {},
  txsPerSecond: {},
};
