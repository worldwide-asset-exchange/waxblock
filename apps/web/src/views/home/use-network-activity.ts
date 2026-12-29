import { use, useEffect, useReducer } from "react";

import config from "../../app/config";
import { SocketContext } from "../../app/contexts/socket-context";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { advancingHead } from "../../app/utilities/chain-head";
import { unixSeconds } from "../../app/utilities/date";
import { appendSample, contractSeries, type History } from "./activity-history";

type Head = {
  head_block_num: number;
  last_irreversible_block_num?: number;
  head_block_producer?: string;
};

type Statistics = {
  market_data?: {
    ath?: { usd?: number };
    atl?: { usd?: number };
    current_price?: { usd?: number };
    market_cap?: { usd?: number };
    price_change_percentage_24h?: number;
  };
  total_accounts?: number;
  total_accounts_change?: number;
  atomicassets?: { assets_count?: number; transfers_24h?: number | string };
};

type Contract = { name: string; count: number };
type Sample<T> = { timestamp?: string; data: T };

// Undefined while waiting for the first update, null when the feed has stalled.
export type NetworkActivity = {
  connection: "Connecting" | "Connected" | "Disconnected" | "Local";
  head?: Head | null;
  statistics?: Statistics | null;
  tps?: { value: number; time: number | null; points: History<number> } | null;
  contracts?: {
    time: number | null;
    series: ReturnType<typeof contractSeries>;
  } | null;
};

export function count(value: unknown) {
  if (typeof value === "string" && value.trim()) value = Number(value);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function sampleTime(timestamp?: string) {
  if (typeof timestamp !== "string" || !timestamp) return null;
  const seconds = unixSeconds(timestamp);
  return Number.isFinite(seconds) ? seconds * 1000 : null;
}

const staleMs = 15_000;

function activityTimers(update: (patch: Partial<NetworkActivity>) => void) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const expire = (key: "head" | "statistics" | "tps" | "contracts") => {
    clearTimeout(timers.get(key));
    const timer = setTimeout(
      () => {
        update({ [key]: null });
      },
      key === "statistics" ? 30_000 : staleMs,
    );
    timers.set(key, timer);
  };

  const clearTimers = () => timers.forEach((timer) => clearTimeout(timer));
  return { expire, clearTimers };
}

export function useNetworkActivity() {
  const socket = use(SocketContext);
  // A connection change starts a new snapshot. Never mix two providers' feeds.
  const [activity, update] = useReducer(
    (
      state: NetworkActivity,
      patch: Partial<NetworkActivity>,
    ): NetworkActivity =>
      patch.connection
        ? { connection: patch.connection, ...patch }
        : { ...state, ...patch },
    { connection: config.network_type === "localnet" ? "Local" : "Connecting" },
  );

  // Provider rotation must not extend the initial wait or reset a disconnect.
  useEffect(() => {
    if (activity.connection !== "Connecting") return;
    const timer = setTimeout(
      () => update({ connection: "Disconnected" }),
      staleMs,
    );
    return () => clearTimeout(timer);
  }, [activity.connection]);

  useEffect(() => {
    if (config.network_type === "localnet") {
      const poll = () =>
        BlockchainApiManager.getInfo()
          .then((head) => update({ head }))
          .catch(() => update({ head: null }));
      void poll();
      const timer = setInterval(poll, 30_000);
      return () => clearInterval(timer);
    }

    if (!socket) return;

    let headNumber = 0;
    let points: History<number> = [];
    let history: History<Map<string, number>> = [];
    const styles = new Map<string, number>();
    const { expire, clearTimers } = activityTimers(update);
    const disconnect = () => {
      clearTimers();
      update({ connection: "Disconnected" });
    };
    const connect = () => {
      clearTimers();
      headNumber = 0;
      points = [];
      history = [];
      styles.clear();
      update({ connection: "Connected" });
      expire("head");
      expire("statistics");
      expire("tps");
      expire("contracts");
    };

    const onHead = (head: Head) => {
      const next = advancingHead(head, headNumber);
      if (next === null) return;
      headNumber = next;
      expire("head");
      update({ head });
    };
    const onStatistics = (statistics: Statistics) => {
      if (!statistics) return;
      expire("statistics");
      update({ statistics });
    };
    const onTps = (sample: Sample<number>) => {
      const value = count(sample?.data);
      if (value === null) return;
      const time = sampleTime(sample.timestamp);
      const next = appendSample(points, time, value);
      if (!next) return;
      points = next;
      expire("tps");
      update({ tps: { value, time, points } });
    };
    const onContracts = (sample: Sample<Contract[]>) => {
      if (!Array.isArray(sample?.data)) return;
      const time = sampleTime(sample.timestamp);
      const counts = new Map<string, number>();
      for (const row of sample.data) {
        const name = typeof row?.name === "string" && row.name.trim();
        const actions = count(row?.count);
        if (name && actions !== null) {
          counts.set(name, Math.max(counts.get(name) ?? 0, actions));
        }
      }
      if (sample.data.length && !counts.size) return;
      const next = appendSample(history, time, counts);
      if (!next) return;
      history = next;
      const series = contractSeries(history, counts, styles);
      expire("contracts");
      update({ contracts: { time, series } });
    };

    socket.on("connect", connect);
    socket.on("disconnect", disconnect);
    socket.on("chainInfo", onHead);
    socket.on("statistics", onStatistics);
    socket.on("txsPerSecond", onTps);
    socket.on("topPerSecondDapps", onContracts);
    if (socket.connected) connect();

    return () => {
      clearTimers();
      socket.off("connect", connect);
      socket.off("disconnect", disconnect);
      socket.off("chainInfo", onHead);
      socket.off("statistics", onStatistics);
      socket.off("txsPerSecond", onTps);
      socket.off("topPerSecondDapps", onContracts);
    };
  }, [socket]);

  return activity;
}
