import FetchManager from "../../app/services/fetchManager";
import { dateToISO } from "../../app/utilities/date";

const hour = 3_600_000;
export const ranges = {
  "6h": { count: 6, period: "1h", step: hour },
  "7d": { count: 7, period: "1d", step: 24 * hour },
  "14d": { count: 14, period: "1d", step: 24 * hour },
} as const;
export type Range = keyof typeof ranges;
export const metrics = ["transactions", "actions"] as const;

export type Interval = {
  start: number;
  transactions: number | null;
  actions: number | null;
  cached?: boolean;
};

type Usage = {
  period?: string;
  from?: string;
  to?: string;
  last_indexed_block_time?: string;
  tx_count?: number;
  action_count?: number;
};

function count(value?: number) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export async function loadHistory(
  endpoint: string,
  range: Range,
  end: number,
  signal: AbortSignal,
  previous?: Interval[],
) {
  const { count: size, step, period } = ranges[range];
  const rows = Array.from({ length: size }, (_, index): Interval => ({
    start: end - (index + 1) * step,
    transactions: null,
    actions: null,
  }));

  // Hyperion returns one interval per call. Limit the whole series as well
  // as individual calls, without changing the user's selected history node.
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(20_000)]);
  let failures = 0;
  let stop = false;
  for (let i = 0; i < size && !deadline.aborted; i += 2) {
    await Promise.all(
      rows.slice(i, i + 2).map(async (row) => {
        const to = new Date(row.start + step).toISOString();
        try {
          const data: Usage = await FetchManager.get(endpoint, {
            path: "/v2/stats/get_action_usage",
            params: { period, end_date: to },
            singleEndpoint: true,
            signal: deadline,
            timeout: 5_000,
          });
          const indexed = data?.last_indexed_block_time;
          // Hyperion caches 24h and 1d under the same start and end times.
          if (
            (data?.period !== period &&
              !(period === "1d" && data?.period === "24h")) ||
            dateToISO(data.from) !== new Date(row.start).toISOString() ||
            dateToISO(data.to) !== to ||
            (indexed != null && (dateToISO(indexed) ?? "") < to)
          )
            return;
          row.transactions = count(data.tx_count);
          row.actions = count(data.action_count);
        } catch (error) {
          signal.throwIfAborted();
          const data = (error as { data?: { res?: Response; status?: number } })
            ?.data;
          const status = data?.res?.status ?? data?.status;
          if (status === 429 || status === 404) stop = true;
          failures++;
        }
      }),
    );
    if (stop || failures >= 3) break;
  }
  signal.throwIfAborted();
  // The query key fixes the network, endpoint and completed UTC window.
  // A refresh can verify one metric while the other is unavailable.
  for (const [index, row] of rows.entries()) {
    const prior = previous?.[index];
    if (prior?.start !== row.start) continue;
    for (const metric of metrics) {
      if (row[metric] == null && prior[metric] != null) {
        row[metric] = prior[metric];
        row.cached = true;
      }
    }
  }
  return rows;
}
