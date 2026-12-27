import type { API } from "@wharfkit/antelope";

import config from "../config";
import type { HyperionTransactionResponse } from "../types/blockchain";
import {
  getEndpointLists,
  resolveNetworkEndpoints,
} from "../utilities/network-endpoints";
import FetchManager from "./fetchManager";
import { normalizeV2Transaction } from "./historyAdapters";

type LookupFailure =
  | "invalid"
  | "missing"
  | "pending"
  | "indexing"
  | "failed"
  | "forked"
  | "unavailable";

export class TransactionLookupError extends Error {
  constructor(
    readonly reason: LookupFailure,
    readonly nextRound = 0,
    readonly unavailable: ReadonlySet<string> = new Set(),
    readonly nextRpc = 0,
  ) {
    super(`Transaction lookup: ${reason}`);
  }
}

async function readHistory(
  endpoint: string,
  requested: string,
  signal?: AbortSignal,
) {
  try {
    const data: HyperionTransactionResponse = await FetchManager.get(endpoint, {
      path: `/v2/history/get_transaction?id=${requested}`,
      singleEndpoint: true,
      timeout: 3000,
      signal,
    });
    signal?.throwIfAborted();
    const mismatched = (id?: string) =>
      id != null && id.toLowerCase() !== requested;
    if (
      !data ||
      mismatched(data.trx_id) ||
      data.actions?.some((action) => mismatched(action.trx_id))
    )
      return "unavailable";

    if (data.pending === true || data.status === "pending") return "pending";
    // Hyperion may omit actions entirely on a miss, echoing just the ID.
    if (
      data.executed === false &&
      !data.error &&
      (data.actions?.length === 0 ||
        (data.trx_id && data.actions === undefined))
    )
      return "missing";

    const transaction = normalizeV2Transaction(data);
    return transaction?.id ? transaction : "unavailable";
  } catch (error) {
    signal?.throwIfAborted();
    // A bare HTTP 404 can also mean that the history route is unsupported.
    const body = (error as { data?: { message?: string; res?: Response } })
      ?.data;
    return body?.res?.status === 404 && body.message === "Transaction not found"
      ? "missing"
      : "unavailable";
  }
}

// Recent status is optional on chain nodes. It can explain a gap in history,
// but never supplies actions, execution success or a verified finality height.
async function recentStatus(
  rpc: string,
  id: string,
  timeout: number,
  signal?: AbortSignal,
): Promise<LookupFailure | "unknown" | undefined> {
  try {
    const status: Pick<API.v1.GetTransactionStatusResponse, "state"> =
      await FetchManager.post(rpc, {
        path: "/v1/chain/get_transaction_status",
        data: { id },
        signal,
        singleEndpoint: true,
        timeout,
      });
    switch (status?.state) {
      case "UNKNOWN":
        return "unknown";
      case "LOCALLY_APPLIED":
        return "pending";
      case "IN_BLOCK":
      case "IRREVERSIBLE":
        return "indexing";
      case "FAILED":
        return "failed";
      case "FORKED_OUT":
        return "forked";
    }
  } catch {
    signal?.throwIfAborted();
  }
}

// Start with the selection and wrap on smaller networks without changing settings.
function providersForRound(
  urls: string[],
  selected: string | undefined,
  offset: number,
  size: number,
) {
  const providers = [
    ...new Set(urls.map((url) => url.replace(/\/+$/, "")).filter(Boolean)),
  ];
  const start = Math.max(0, providers.indexOf(selected?.replace(/\/+$/, "")));
  return Array.from(
    { length: Math.min(size, providers.length) },
    (_, i) => providers[(start + offset + i) % providers.length],
  );
}

export const isTransactionId = (id: string) => /^[a-f0-9]{64}$/i.test(id);

export async function getTransaction(
  id: string,
  signal?: AbortSignal,
  previous?: Error,
) {
  if (!isTransactionId(id)) throw new TransactionLookupError("invalid");
  const requested = id.toLowerCase();
  const last =
    previous instanceof TransactionLookupError ? previous : undefined;
  const local = config.network_type === "localnet";
  const selected = local ? undefined : resolveNetworkEndpoints();
  const endpoints = local
    ? {
        historyV2: Object.keys(config.endpoints.historyV2),
        rpc: [config.endpoints.default],
      }
    : getEndpointLists();
  const round = last?.nextRound ?? 0;
  const providers = providersForRound(
    endpoints.historyV2,
    selected?.historyV2Endpoint,
    round * 2,
    2,
  );
  const unavailable = new Set(last?.unavailable);
  let reason = last?.reason;
  if (reason === "missing" || reason === "unavailable") reason = undefined;

  for (const endpoint of providers) {
    signal?.throwIfAborted();
    const result = await readHistory(endpoint, requested, signal);
    if (typeof result !== "string") return { ...result, id };
    // A miss on a partial index can't clear a different provider's outage.
    if (result === "unavailable") unavailable.add(endpoint);
    else unavailable.delete(endpoint);
    if (result === "pending") reason ??= result;
  }

  let nextRpc = last?.nextRpc ?? 0;
  if (reason !== "indexing") {
    // Several adjacent nodes may lack this route. Share one time budget
    // across them and resume with the next node on the next round.
    const deadline = performance.now() + 1500;
    const nodes = providersForRound(
      endpoints.rpc,
      selected?.rpcEndpoint,
      nextRpc,
      3,
    );
    for (const rpc of nodes) {
      signal?.throwIfAborted();
      const remaining = deadline - performance.now();
      if (remaining <= 0) break;
      nextRpc++;
      const status = await recentStatus(rpc, requested, remaining, signal);
      if (!status) continue;
      if (status !== "unknown") reason = status;
      break;
    }
  }
  reason ??= unavailable.size || !providers.length ? "unavailable" : "missing";
  throw new TransactionLookupError(reason, round + 1, unavailable, nextRpc);
}
