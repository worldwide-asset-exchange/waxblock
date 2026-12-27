import type { FastifyInstance } from "fastify";

import { buildInfo } from "../../../../../../scripts/build-info.mjs";
import config from "../../../config/config.js";
import FetchManager from "../../../services/fetchManager.js";
import { getPool } from "../../../services/roundRobin.js";
import { state } from "../../../state.js";
import type { ChainInfo } from "../../../types/chain.js";

// Health for load balancers and orchestrators.
// 200 only when (1) the configured chain RPC answers get_info within the timeout and its head block is
// recent, and (2) the slow-changing caches the explorer depends on are populated (tokens: mainnet only). Otherwise 503.
// The upstream probe is cached for CHECK_TTL_MS so a monitor polling every few seconds from many
// locations cannot multiply load on the chain endpoint.
const CHECK_TTL_MS = 10 * 1000;
const RPC_TIMEOUT_MS = 5 * 1000;
const MAX_HEAD_AGE_S = Number(process.env.HEALTH_MAX_HEAD_AGE_SECONDS || 60);

// BLOCKCHAIN_DEFAULT may hold a provider list (services/roundRobin.ts). The probe tries the
// providers in round-robin order within one overall RPC_TIMEOUT_MS budget. A provider that does not
// answer, answers with an error, or serves a stale head block is marked failed (skipped for 30 s by
// every caller) and the next one is tried. The API is healthy when at least one provider is.
async function probeOne(endpoint: string, timeoutMs: number) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${endpoint}/v1/chain/get_info`, {
      signal: controller.signal,
      headers: { "User-Agent": FetchManager.USER_AGENT },
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return { ok: false as const, error: `get_info HTTP ${res.status}` };
    }
    const info = (await res.json()) as ChainInfo;
    const headAge = Math.round(
      (Date.now() - Date.parse(info.head_block_time + "Z")) / 1000,
    );
    return {
      ok: headAge <= MAX_HEAD_AGE_S,
      head_block_num: info.head_block_num,
      head_block_age_seconds: headAge,
      latency_ms: Date.now() - started,
    };
  } catch (err) {
    return {
      ok: false as const,
      error:
        err instanceof Error && err.name === "AbortError"
          ? "get_info timeout"
          : "get_info unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeChain() {
  const pool = getPool(config.endpoints.default);
  const deadline = Date.now() + RPC_TIMEOUT_MS;
  const order = pool.order();
  let result: Awaited<ReturnType<typeof probeOne>> = {
    ok: false,
    error: "no RPC provider configured",
  };
  for (const [index, endpoint] of order.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    // Leave time for the next provider even if this one never responds.
    result = await probeOne(
      endpoint,
      Math.ceil(remaining / (order.length - index)),
    );
    if (result.ok) {
      pool.recordSuccess(result.latency_ms);
      break;
    }
    pool.markFailed(endpoint);
  }
  return result;
}

function freshness(
  present: boolean,
  updatedAt: number | undefined,
  intervalMinutes: number,
) {
  const age =
    present && updatedAt != null && Number.isFinite(updatedAt)
      ? Math.max(0, Math.floor((Date.now() - updatedAt) / 1000))
      : null;
  const staleAfter = 2 * intervalMinutes * 60;
  return {
    status: !present
      ? "empty"
      : age === null
        ? "unknown"
        : age >= staleAfter
          ? "stale"
          : "fresh",
    age_seconds: age,
    stale_after_seconds: staleAfter,
  };
}

function realtimeHealth() {
  const feed = state.realtime;
  if (!feed) return { status: "idle", last_block_age_seconds: null };
  const age = Math.floor(
    (Date.now() - (feed.lastBlockAt ?? feed.startedAt)) / 1000,
  );
  return {
    status:
      age >= 15 ? "stalled" : feed.lastBlockAt == null ? "starting" : "active",
    last_block_age_seconds: feed.lastBlockAt == null ? null : age,
  };
}

function upstreamHealth() {
  const { nfts, ...endpoints } = config.endpoints;
  return Object.fromEntries(
    Object.entries({ ...endpoints, ...nfts }).map(([name, urls]) => [
      name,
      getPool(urls).diagnostics(),
    ]),
  );
}

export default function health(app: FastifyInstance) {
  // Cache the promise itself so concurrent monitors share one in-flight probe.
  let probe: ReturnType<typeof probeChain> | undefined;
  let checkedAt = 0;
  for (const path of ["/health", "/health/details"]) {
    app.get(path, async (_request, reply) => {
      if (!probe || Date.now() - checkedAt > CHECK_TTL_MS) {
        checkedAt = Date.now();
        probe = probeChain();
      }
      const chain = await probe;
      const { cacheData } = state;
      const caches = {
        producers:
          Array.isArray(cacheData?.producers) && cacheData.producers.length > 0,
        // The tokens cache is filled by a mainnet-only cron (crons/index.ts), so it is always empty on
        // other networks. Require it only on mainnet, or every testnet origin reports 503 forever.
        tokens:
          config.network_type !== "mainnet" ||
          (Array.isArray(cacheData?.tokens) && cacheData.tokens.length > 0),
      };
      const ok = chain.ok && caches.producers && caches.tokens;
      const diagnostics = {
        upstreams: upstreamHealth(),
        realtime: realtimeHealth(),
        last_refresh_failure_at: state.refreshFailures ?? {},
        caches: {
          producers: freshness(
            caches.producers,
            cacheData?.producersUpdatedAt,
            45,
          ),
          proxies: freshness(
            !!cacheData?.proxies?.length,
            cacheData?.proxiesUpdatedAt,
            30,
          ),
          tokens:
            config.network_type === "mainnet"
              ? freshness(caches.tokens, cacheData?.tokensUpdatedAt, 5)
              : null,
          market_data: freshness(
            !!cacheData?.statistics?.market_data,
            cacheData?.marketDataUpdatedAt,
            5,
          ),
          atomic_transfers: freshness(
            cacheData?.statistics?.atomicassets?.transfers_24h_updated_at !=
              null,
            cacheData?.statistics?.atomicassets?.transfers_24h_updated_at,
            60,
          ),
        },
      };
      const degraded: string[] = [];
      for (const [name, cache] of Object.entries(diagnostics.caches)) {
        if (cache?.status === "stale") degraded.push(`${name}_stale`);
      }
      for (const [name, pool] of Object.entries(diagnostics.upstreams)) {
        if (
          pool.configured > 0 &&
          pool.cooling_down === pool.configured &&
          (pool.last_success_at === null ||
            (pool.last_failure_at ?? 0) > pool.last_success_at)
        ) {
          degraded.push(`${name}_unavailable`);
        }
      }
      if (diagnostics.realtime.status === "stalled")
        degraded.push("realtime_stalled");
      return reply
        .header("Cache-Control", "no-store")
        .code(ok ? 200 : 503)
        .send({
          status: ok ? "ok" : "unavailable",
          network: config.network_type,
          ...buildInfo,
          chain,
          caches,
          degraded,
          ...(path === "/health/details" && { diagnostics }),
        });
    });
  }
}
