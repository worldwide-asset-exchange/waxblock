# API reference

Base URLs: mainnet is served by `https://waxblock-api.waxsweden.org` (EOS Sweden), `https://waxblock-api.eosusa.io` and `https://waxblock-api.eosphere.io` (the UI round-robins across them); testnet is served by `https://waxblock-testnet-api.waxsweden.org`, `https://waxblock-testnet-api.eosusa.io` and `https://waxblock-testnet-api.eosphere.io` (round-robined the same way).
All responses are JSON. All routes are `GET`, read-only and unauthenticated. CORS allows every origin.

## REST routes (`/api/v1`)

| Route | Returns | Source / refresh |
|---|---|---|
| `/health` | Readiness and a short list of degraded services | live RPC check, cached 10 s |
| `/health/details` | Same readiness summary plus operator diagnostics | shares the `/health` RPC check |
| `/test` | `{"status":"ok"}` — process liveness only, says nothing about data | — |
| `/producers` | Block producers with rank, votes, bp.json metadata and schedule flags | cache, every 45 min |
| `/proxies` | Voting proxies | cache, every 30 min |
| `/tokens` | Token list with market data | cache, every 30 min |
| `/tokens/stats` | WAX price, market cap and combined token market cap (USD) | cache |
| `/tokens/:key` | One token. `key` = `<symbol>-<chain>-<contract>`, for example `TLM-wax-alien.worlds` | cache |
| `/tokens/topHolders/:key` | Top holders of a token | live RPC/Light API |
| `/tokens/holdersCount/:key` | Number of holders of a token | live RPC/Light API |
| `/cache` | The complete in-memory cache (debugging) | cache |

### `/health`

```json
{
  "status": "ok",
  "network": "mainnet",
  "version": "1.5.4",
  "commit": "3d8a23c",
  "chain": { "ok": true, "head_block_num": 464777476, "head_block_age_seconds": 0, "latency_ms": 153 },
  "caches": { "producers": true, "tokens": true },
  "degraded": []
}
```

- `200` when one of the configured RPC providers (`BLOCKCHAIN_DEFAULT`, tried in turn) answers `get_info` within
  5 s in total, its head block is at most `HEALTH_MAX_HEAD_AGE_SECONDS` (default 60) old, and the producer cache is populated.
  Mainnet also requires a populated token cache. Each attempt gets an equal share of the remaining time
  across the remaining providers. Concurrent checks share the same probe, cached for 10 seconds.
- `503` otherwise, with `status: "unavailable"` and the failing part in `chain` or `caches`.
- `version` comes from the root `package.json`. `commit` is the seven-character Git revision or `null` if unavailable.
- After a cold start (empty cache) on mainnet, `/health` returns `503` for about 2–3 minutes until the token list is built.
  This is correct: the instance cannot serve complete data yet.

`degraded` lists advisory flags without changing readiness. Examples include `tokens_stale` for a stale cache,
`history_unavailable` when all providers in the history pool are cooling down after failures with no subsequent
success, and `realtime_stalled` when block processing stops advancing. A working fallback keeps the pool
off this list. An empty list means no such conditions were observed.

### `/health/details`

Returns the same HTTP status and summary as `/health`, plus a `diagnostics` object on both `200` and `503`.

- `upstreams` reports `configured` and `cooling_down` endpoint counts, `last_success_at`, `last_failure_at`
  and `last_success_latency_ms` per provider pool. Identical pool configurations share observations.
  Failures count when they trigger failover. A provider stays in cooldown for 30 seconds.
  Apart from the chain probe, these observations come from normal traffic. Unobserved values are `null`.
- `caches` reports `status`, `age_seconds` and `stale_after_seconds` per cache. Data becomes `stale` after
  90 minutes for `producers`, 60 for `proxies`, 10 for `tokens` and `market_data`, and 120 for `atomic_transfers`.
  Other statuses are `fresh`, `empty` and `unknown` (data without a usable timestamp). Age is `null` when
  unavailable. The entire `tokens` entry is `null` outside mainnet.
- `last_refresh_failure_at` maps cache names to their latest failed refresh since process start.
  Entries remain after recovery. All `_at` timestamps in diagnostics use Unix milliseconds.
- `realtime.status` is `idle` without connected clients, `starting` before the first processed block,
  `active` while blocks advance, or `stalled` after 15 seconds without progress while running.
  `realtime.last_block_age_seconds` is `null` until a block is processed in the current session.

## WebSocket (`/socket/`)

socket.io v4, path `/socket`, transport `websocket`.

| Direction | Event | Payload |
|---|---|---|
| server → client, on connect | `statistics` | network statistics and WAX market data |
| server → client | `statistics` | updated statistics (several jobs) |
| server → client | `chainInfo` | RPC `get_info` result, every second |
| server → client | `topDapps`, `topPerSecondDapps` | most active contracts |
| server → client | `txsPerSecond` | transactions per second |
| server → client (room) | `transactions` | live transactions, to clients in room `transactions` |
| client → server | `join` / `leave` | room name, for example `transactions` |

The live block jobs run only while at least one client is connected, so an idle instance puts almost no load on the RPC.
