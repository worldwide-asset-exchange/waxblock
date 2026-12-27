import BlockchainApiManager from "../../app/services/blockchainApiManager";
import {
  decrementDecimalString,
  readHistoryPage,
} from "../../app/services/historyAdapters";
import type { HyperionAction } from "../../app/types/blockchain";
import { resolveNetworkEndpoints } from "../../app/utilities/network-endpoints";

// A request budget also bounds the set of action identities for sparse filters.
const maxRequests = 200;
const limit = 500;
const windowMs = 89 * 24 * 60 * 60 * 1000;

// Reviver source text isn't available in every browser. Skip quoted strings
// (including escapes) and quote only numbers JSON.parse could round or reformat.
function parseHistory(text: string) {
  const tokens =
    /"[^"\\]*(?:\\.[^"\\]*)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  return JSON.parse(
    text.replace(tokens, (token) => {
      if (
        token.startsWith('"') ||
        (Number.isSafeInteger(Number(token)) && !/[.eE]/.test(token))
      )
        return token;
      return '"' + token + '"';
    }),
  );
}

export function actionSequence(action: HyperionAction) {
  return action.global_sequence ?? action.receipts?.[0]?.global_sequence;
}

function* dateWindows({ after, before }: Record<string, string>) {
  // Open-ended history can be traversed by sequence alone.
  if (!after) {
    yield before ? { before } : {};
    return;
  }
  const start = Date.parse(after);
  let end = before ? Date.parse(before) : undefined;
  if (!Number.isFinite(start) || (end !== undefined && !Number.isFinite(end)))
    throw new Error("Invalid date range");
  while (end === undefined || end >= start) {
    // Use local time only to split the range. The provider determines the head.
    const lower = Math.max(start, (end ?? Date.now()) - windowMs + 1);
    yield {
      after: new Date(lower).toISOString(),
      ...(end !== undefined && { before: new Date(end).toISOString() }),
    };
    // Both Hyperion timestamp bounds are inclusive.
    end = lower - 1;
  }
}

export type ExportWarning =
  "limit" | "inconsistent" | "interrupted" | "unverified" | null;

export async function scanHistory(
  account: string,
  request: Record<string, string>,
  signal: AbortSignal,
  onPage: (actions: HyperionAction[]) => boolean,
): Promise<ExportWarning> {
  const endpoint = resolveNetworkEndpoints().historyV2Endpoint;
  let requests = 0;
  let nextRequest = 0;
  let warning: ExportWarning = null;
  for (const bounds of dateWindows(request)) {
    let upper: string | null = null;
    let read = 0;
    let expected: number | null = null;
    let minimum = 0;
    while (true) {
      signal.throwIfAborted();
      if (++requests > maxRequests) return "limit";
      // Allow a short burst, then pace long scans across pages and date windows.
      const wait = nextRequest - performance.now();
      if (requests > 3 && wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
        signal.throwIfAborted();
      }
      nextRequest = performance.now() + 1000;
      let page: ReturnType<typeof readHistoryPage>;
      try {
        const result = await BlockchainApiManager.getV2Actions(
          account,
          {
            ...request,
            ...bounds,
            limit,
            skip: 0,
            sort: "desc",
            ...(upper !== null && { global_sequence: "0-" + upper }),
          },
          { signal, parseJson: parseHistory },
        );
        page = readHistoryPage(result);
        if (page.actions.length > limit)
          throw new Error("Invalid history page size");
      } catch (error) {
        signal.throwIfAborted();
        if (requests === 1) throw error;
        return "interrupted";
      }
      signal.throwIfAborted();
      if (resolveNetworkEndpoints().historyV2Endpoint !== endpoint)
        warning = "inconsistent";
      const { actions, totalValue, minimum: lowerBound } = page;

      // Each cursor narrows the query. Its total counts only the remaining rows.
      minimum = Math.max(minimum, read + (lowerBound ?? 0));
      if (totalValue !== null) {
        if (expected !== null && expected !== read + totalValue)
          warning = "inconsistent";
        expected = read + totalValue;
      }
      read += actions.length;
      if (!onPage(actions)) return "limit";
      // Some providers clamp page size. Continue a short page when the
      // reported count proves there is more history and we have a cursor.
      if (
        !actions.length ||
        (actions.length < limit && read >= minimum) ||
        expected === read
      ) {
        if (read < minimum || (expected !== null && read !== expected))
          warning = "inconsistent";
        else if (expected === null) warning ??= "unverified";
        break;
      }

      // Only advance past a strictly descending page. An ignored range filter
      // must never cause an endless loop or a jump over unseen actions.
      let previous: bigint | undefined;
      for (const action of actions) {
        const sequence = actionSequence(action);
        if (
          !/^\d+$/.test(String(sequence)) ||
          (typeof sequence === "number" && !Number.isSafeInteger(sequence))
        )
          return "inconsistent";
        const current = BigInt(sequence);
        if (
          (previous !== undefined && current >= previous) ||
          (upper !== null && current > BigInt(upper))
        )
          return "inconsistent";
        previous = current;
      }
      upper = decrementDecimalString(String(previous));
      if (upper === null) return "inconsistent";
    }
  }
  return warning;
}
