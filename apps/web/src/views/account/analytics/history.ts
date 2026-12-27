import config from "../../../app/config";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { checkEndpointHealth } from "../../../app/services/endpointHealth";
import { HYPERION_RESULT_WINDOW } from "../../../app/services/historyAdapters";
import type { HyperionAction } from "../../../app/types/blockchain";
import { dateToISO } from "../../../app/utilities/date";

export type TimeWindow = { start: number; end: number };
export type AnalyticsRange = 1 | 7 | 30 | TimeWindow;
type Cursor = TimeWindow & {
  scanned: number;
  expected: number;
  endpoint: string;
};
export type Batch = Cursor & {
  indexedFrom?: number;
  lagging: boolean;
  rows: HyperionAction[];
  verified: boolean;
  coverage: "limit" | "interrupted" | "complete";
};
const day = 86_400_000;
// Some configured Hyperion providers reject limits above 100.
const pageSize = 100;
const maxPages = 25;

export function utcRange(start: string, end: string): TimeWindow {
  return { start: Date.parse(start), end: Date.parse(end) + day - 1 };
}

type HistoryPage = {
  actions: HyperionAction[];
  total?: number | { value: number; relation?: string };
  error?: unknown;
};

export async function loadBatch(
  account: string,
  range: AnalyticsRange,
  signal: AbortSignal,
  source?: Cursor | string,
): Promise<Batch> {
  const cursor = typeof source === "string" ? undefined : source;
  // Fresh scans can fail over until the first page succeeds. All later
  // offsets and comparisons belong to that same provider.
  let endpoint = typeof source === "string" ? source : source?.endpoint;
  const now = Date.now();
  const end =
    cursor?.end ?? (typeof range === "number" ? now : Math.min(now, range.end));
  const start =
    cursor?.start ??
    (typeof range === "number" ? end - range * day : range.start);
  if (!(start < end)) throw new Error("Invalid analytics date range");
  const params = {
    after: new Date(start).toISOString(),
    before: new Date(end).toISOString(),
    sort: "desc",
    track: true,
  };
  const rows: HyperionAction[] = [];
  let coverage: Batch["coverage"] = "limit";
  let expected = cursor?.expected ?? 0;
  let scanned = cursor?.scanned ?? 0;
  let verified = false;
  for (
    let page = 0;
    page < maxPages && scanned < HYPERION_RESULT_WINDOW;
    page++
  ) {
    signal.throwIfAborted();
    const limit = Math.min(pageSize, HYPERION_RESULT_WINDOW - scanned);
    let result: HistoryPage;
    try {
      result = await BlockchainApiManager.getV2Actions(
        account,
        { ...params, limit, skip: scanned },
        {
          signal,
          endpoint,
          retries: 1,
          onEndpointSuccess: (url) => {
            endpoint = url;
          },
        },
      );
      signal.throwIfAborted();
      if (
        !Array.isArray(result?.actions) ||
        result.error ||
        result.actions.length > limit
      )
        throw new Error("Invalid history response");
    } catch (error) {
      signal.throwIfAborted();
      if (!rows.length) throw error;
      coverage = "interrupted";
      break;
    }

    // Pagination counts raw history rows, including notifications and overlaps.
    const { actions, total } = result;
    rows.push(...actions);
    scanned += actions.length;
    const value = typeof total === "number" ? total : total?.value;
    const hasTotal = Number.isSafeInteger(value) && value >= 0;
    const lowerBound = typeof total === "object" && total?.relation === "gte";
    if (hasTotal) expected = Math.max(expected, value);
    // Even a short page can be capped by a provider. A lower bound alone
    // cannot confirm that this was the last page.
    const exhausted = hasTotal ? !lowerBound : actions.length < limit;
    if (scanned >= expected && (exhausted || !actions.length)) {
      coverage = "complete";
      verified = hasTotal && !lowerBound && scanned === value;
      break;
    }
    if (!actions.length) {
      if (!rows.length) throw new Error("History did not advance");
      coverage = "interrupted";
      break;
    }
  }
  if (!endpoint) throw new Error("Missing history provider");
  const provider = await checkEndpointHealth("historyV2", endpoint);
  signal.throwIfAborted();
  let indexedFrom = provider.coverage === "full" ? start : provider.dataSince;
  // Some providers keep old blocks but prune the corresponding action index.
  // Check for any chain activity near the start, independent of this account.
  if (coverage === "complete" && indexedFrom <= start) {
    const before = Math.min(start + day / 24, end);
    const probe = await BlockchainApiManager.getV2Actions(
      undefined,
      {
        after: params.after,
        before: new Date(before).toISOString(),
        sort: "asc",
        limit: 1,
        track: false,
      },
      { signal, endpoint, timeout: 5000 },
    ).catch(() => undefined);
    const row = probe?.actions?.[0];
    const time = Date.parse(dateToISO(row?.timestamp ?? row?.["@timestamp"]));
    if (!(start <= time && time <= before)) indexedFrom = undefined;
  }
  signal.throwIfAborted();
  return {
    rows,
    coverage,
    scanned,
    expected,
    start,
    end,
    verified,
    endpoint,
    indexedFrom,
    lagging: provider.dataUntil == null || provider.dataUntil < end - 60000,
  };
}

export function nextBatch({
  endpoint,
  start,
  end,
  coverage,
  scanned,
  expected,
}: Batch): Cursor | undefined {
  if (coverage !== "complete" && scanned < HYPERION_RESULT_WINDOW)
    return { start, end, scanned, expected, endpoint };
}

export type Analytics = ReturnType<typeof summarize>;
export type Partner = {
  name: string;
  transfers: number;
  incoming: bigint;
  outgoing: bigint;
  net: bigint;
};

export function summarize(account: string, batches: Batch[]) {
  const {
    start,
    end,
    coverage,
    scanned,
    verified,
    endpoint,
    indexedFrom,
    lagging,
  } = batches[batches.length - 1];
  const duration = end - start;
  const interval =
    duration <= day ? day / 24 : Math.ceil(duration / (30 * day)) * day;
  const buckets = Array.from(
    { length: Math.ceil(duration / interval) },
    (_, i) => ({
      start: start + i * interval,
      end: Math.min(end, start + (i + 1) * interval),
      transactions: 0,
      actions: 0,
      incoming: 0n,
      outgoing: 0n,
      net: 0n,
    }),
  );
  const transactions = new Set<string>();
  const actions = new Set<string>();
  const contracts = new Map<string, number>();
  const counterparties = new Map<string, Partner>();
  let incoming = 0n;
  let outgoing = 0n;
  let oldest = end;
  let incomplete = false;

  for (const row of batches.flatMap((batch) => batch.rows)) {
    const act = row?.act;
    const id = row?.trx_id;
    const stamp = row?.timestamp || row?.["@timestamp"];
    const time = typeof stamp === "string" ? Date.parse(dateToISO(stamp)) : NaN;
    if (
      !Number.isFinite(time) ||
      time < start ||
      time > end ||
      typeof id !== "string" ||
      !id ||
      !isName(act?.account) ||
      !act.name
    ) {
      incomplete = true;
      continue;
    }
    oldest = Math.min(oldest, time);
    if (row.executed === false || (row.status && row.status !== "executed"))
      continue;
    if (row.receiver && row.receiver !== act.account) continue;

    // A grouped Hyperion row can contain several identical executions, each
    // followed by its notification receipts. Count only contract receipts.
    const primary =
      Array.isArray(row.receipts) && row.receipts.length
        ? row.receipts.filter((receipt) => receipt?.receiver === act.account)
        : [row];
    const bucket =
      buckets[
        Math.min(buckets.length - 1, Math.floor((time - start) / interval))
      ];
    for (const receipt of primary) {
      const sequence = receipt.global_sequence ?? row.global_sequence;
      const key =
        sequence != null
          ? `seq:${sequence}`
          : row.action_ordinal != null
            ? `${id}:${row.action_ordinal}`
            : `${id}:${JSON.stringify(act)}`;
      if (actions.has(key)) {
        incomplete = true;
        continue;
      }
      actions.add(key);
      bucket.actions++;
      contracts.set(act.account, (contracts.get(act.account) ?? 0) + 1);
      if (!transactions.has(id)) {
        transactions.add(id);
        bucket.transactions++;
      }
      if (act.account !== "eosio.token" || act.name !== "transfer") continue;
      const { from, to } = act.data ?? {};
      if (!isName(from) || !isName(to)) {
        incomplete = true;
        continue;
      }
      if (from === to || (from !== account && to !== account)) continue;
      const units = systemUnits(act.data);
      if (units === null) {
        incomplete = true;
        continue;
      }
      if (!units) continue;
      const other = from === account ? to : from;
      const partner = counterparties.get(other) ?? {
        name: other,
        transfers: 0,
        incoming: 0n,
        outgoing: 0n,
        net: 0n,
      };
      partner.transfers++;
      const direction = to === account ? "incoming" : "outgoing";
      bucket[direction] += units;
      partner[direction] += units;
      partner.net = partner.incoming - partner.outgoing;
      bucket.net = bucket.incoming - bucket.outgoing;
      counterparties.set(other, partner);
      if (to === account) incoming += units;
      else outgoing += units;
    }
  }
  // An exact row total only describes the part of history this provider indexes.
  const providerLimited = lagging || indexedFrom == null || indexedFrom > start;
  const partial = coverage !== "complete" || incomplete || providerLimited;
  const coveredFrom =
    coverage === "complete" && indexedFrom != null
      ? Math.max(start, Math.min(oldest, indexedFrom))
      : oldest;
  return {
    endpoint,
    providerLimited,
    oldest,
    start,
    end,
    scanned,
    coverage,
    coveredFrom,
    partial,
    canCompare: verified && !partial,
    interval,
    transactions: transactions.size,
    actions: actions.size,
    buckets,
    incoming,
    outgoing,
    net: incoming - outgoing,
    contracts: [...contracts]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, 5),
    counterparties: [...counterparties.values()],
    incomplete,
  };
}

function isName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!value &&
    /^[a-z1-5.]{0,12}[a-j1-5.]?$/.test(value)
  );
}

// Keep amounts in smallest units, including when totals exceed Number.MAX_SAFE_INTEGER.
// Zero denotes another token, null denotes an unreadable system transfer.
function systemUnits({ quantity, amount, symbol }: Record<string, unknown>) {
  const precision = config.token_precision;
  if (typeof quantity === "string") {
    const parts = quantity.trim().split(/\s+/);
    if (parts.length !== 2) return null;
    [amount, symbol] = parts;
  }
  if (typeof symbol !== "string" || !symbol) return null;
  if (symbol !== config.token_symbol) return 0n;
  if (typeof amount === "number") {
    // Providers sometimes send small amounts as JSON numbers such as 1e-8.
    if (
      amount !== Number(amount.toFixed(precision)) ||
      !Number.isSafeInteger(Math.round(amount * 10 ** precision))
    )
      return null;
    amount = amount.toFixed(precision);
  }
  if (typeof amount !== "string" || !/^\d{1,19}(?:\.\d+)?$/.test(amount))
    return null;
  const [whole, fraction = ""] = amount.split(".");
  if (fraction.length > precision) return null;
  return BigInt(whole + fraction.padEnd(precision, "0"));
}
