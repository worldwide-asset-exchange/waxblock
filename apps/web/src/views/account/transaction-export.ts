import type { HyperionAction } from "../../app/types/blockchain";
import { actionSequence, scanHistory } from "./export-pages";

export type ExportFormat = "csv" | "json" | "wax" | "bookkeeping";
export type ExportProgress = {
  scanned: number;
  matched: number;
  bytes: number;
};
export type HistorySelection = {
  account: string;
  request: Record<string, string> | null;
  filterAction: (action: HyperionAction) => boolean;
};

const maxBytes = 32 * 1024 * 1024;
const previewLimit = 20;

function csvRow(values: unknown[], signedAmountColumn?: number) {
  return (
    values
      .map((value, index) => {
        const text = String(value ?? "");
        // Only a strictly numeric bookkeeping amount may begin with a minus.
        if (index === signedAmountColumn && /^-?\d+(?:\.\d+)?$/.test(text))
          return '"' + text + '"';
        // Spreadsheets may evaluate quoted cells, even after leading whitespace.
        const prefix =
          /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) ||
          /^[\t\r\n]/.test(text)
            ? "'"
            : "";
        return '"' + prefix + text.replace(/"/g, '""') + '"';
      })
      .join(",") + "\r\n"
  );
}

const transferColumns = [
  "Datetime",
  "Sender",
  "Receiver",
  "WAX Amount",
  "Memo",
];
const historyColumns = [
  "Datetime (UTC)",
  "Transaction ID",
  "Block",
  "Global sequence",
  "Action ordinal",
  "Status",
  "Contract",
  "Action",
  "Authorization",
  "Sender",
  "Receiver",
  "Amount",
  "Symbol",
  "Memo",
  "Data",
];

const bookkeepingColumns = [
  "Datetime (UTC)",
  "Sender",
  "Receiver",
  "Symbol",
  "Contract",
  "Signed amount",
  "Memo",
  "Transaction ID",
  "Status",
  "Global sequence",
  "Action ordinal",
];

function exportRow(
  action: HyperionAction,
  format: ExportFormat,
  account: string,
) {
  const { act, trx_id, block_num, action_ordinal } = action;
  const global_sequence = actionSequence(action);
  const receipt = action.receipt;
  const status =
    action.status ??
    action.trx_status ??
    action.transaction_status ??
    (receipt && typeof receipt === "object" && "status" in receipt
      ? receipt.status
      : undefined) ??
    (action.pending === true
      ? "pending"
      : action.executed === true
        ? "executed"
        : action.executed === false
          ? "not_executed"
          : "unknown");

  const time = action.timestamp || action["@timestamp"];
  const data = act.data;
  const { from, to, memo } = data ?? {};
  const [quantity, currency] =
    typeof data?.quantity === "string" ? data.quantity.trim().split(/\s+/) : [];
  let amount =
    quantity ||
    String(
      (typeof data?.quantity === "number" ? data.quantity : data?.amount) ?? "",
    );
  const symbol = currency ?? String(data?.symbol ?? "").replace(/^\d+,/, "");
  let text: string;
  if (format === "bookkeeping") {
    // Exclude NFT transfers and unrelated notifications. Never convert a token
    // quantity to a floating point number to change its sign.
    if (
      act.name !== "transfer" ||
      typeof from !== "string" ||
      typeof to !== "string" ||
      (from !== account && to !== account) ||
      !/^\d+(?:\.\d+)?$/.test(amount) ||
      !/^[A-Z]{1,7}$/.test(symbol)
    )
      return null;
    if (from === account && to !== account) amount = "-" + amount;
    text = csvRow(
      [
        time,
        from,
        to,
        symbol,
        act.account,
        amount,
        memo,
        trx_id,
        status,
        global_sequence,
        action_ordinal,
      ],
      5,
    );
  } else if (format === "json") {
    text = JSON.stringify({ ...action, status });
  } else if (format === "wax") {
    text = csvRow([time, from, to, amount, memo]);
  } else {
    text = csvRow([
      time,
      trx_id,
      block_num,
      global_sequence,
      action_ordinal,
      status,
      act.account,
      act.name,
      JSON.stringify(act.authorization),
      from,
      to,
      amount,
      symbol,
      memo,
      JSON.stringify(data),
    ]);
  }
  return {
    text,
    time,
    contract: act.account,
    name: act.name,
    from: String(from ?? ""),
    to: String(to ?? ""),
    amount,
    symbol,
    memo: String(memo ?? ""),
    id: trx_id,
    status: String(status),
  };
}

export type PreparedExport = Awaited<ReturnType<typeof prepareHistoryExport>>;

export async function prepareHistoryExport(
  { account, request, filterAction }: HistorySelection,
  format: ExportFormat,
  signal: AbortSignal,
  progress: (counts: ExportProgress) => void,
  coverageUncertain = false,
) {
  if (!request) throw new Error("Incompatible history filters");
  const json = format === "json";
  const columns =
    format === "wax"
      ? transferColumns
      : format === "bookkeeping"
        ? bookkeepingColumns
        : historyColumns;
  const chunks: BlobPart[] = json ? [] : [csvRow(columns)];
  const preview: (Omit<ReturnType<typeof exportRow>, "text"> & {
    index: number;
  })[] = [];
  const seen = new Set<string>();
  const transactions = new Set<string>();
  const encoder = new TextEncoder();
  let scanned = 0;
  let matched = 0;
  let bytes = 0;
  let overlap = false;

  let warning = await scanHistory(account, request, signal, (actions) => {
    const batch: string[] = [];
    let full = false;
    for (const action of actions) {
      if (
        typeof action?.act?.account !== "string" ||
        !action.act.account ||
        typeof action.act.name !== "string" ||
        !action.act.name ||
        (action.trx_id != null && typeof action.trx_id !== "string")
      )
        throw new Error("Invalid history action");
      scanned++;
      // Multiple identical actions can belong to one transaction. Retain
      // unidentified rows when neither a sequence nor an ordinal is supplied.
      const sequence = actionSequence(action);
      const key = /^\d+$/.test(String(sequence))
        ? `seq:${sequence}`
        : action.trx_id && /^\d+$/.test(String(action.action_ordinal))
          ? `trx:${action.trx_id}:${action.action_ordinal}`
          : null;
      if (key && seen.has(key)) {
        overlap = true;
        continue;
      }
      if (key) seen.add(key);
      if (!filterAction(action)) continue;
      const row = exportRow(action, format, account);
      if (!row) continue;
      const { text, ...summary } = row;
      const line = json && matched ? ",\n" + text : text;
      const size = encoder.encode(line).byteLength;
      if (bytes + size > maxBytes) {
        full = true;
        break;
      }
      batch.push(line);
      bytes += size;
      matched++;
      if (row.id) transactions.add(row.id);
      if (preview.length < previewLimit)
        preview.push({ ...summary, index: matched });
    }
    // Retain serialized pages, not the full graph of provider responses.
    if (batch.length) chunks.push(new Blob(batch));
    progress({ scanned, matched, bytes });
    return !full;
  });
  signal.throwIfAborted();
  if (warning === "interrupted" && !matched)
    throw new Error("Export interrupted");
  if (overlap && (!warning || warning === "unverified"))
    warning = "inconsistent";
  if (coverageUncertain) warning ??= "unverified";
  const complete = warning === "unverified" ? null : !warning;
  if (json) {
    chunks.unshift(
      `{"account":${JSON.stringify(account)},"complete":${complete},"actions":[`,
    );
    chunks.push("]}");
  }
  const blob = new Blob(chunks, {
    type: json ? "application/json;charset=utf-8" : "text/csv;charset=utf-8",
  });
  const name =
    format === "wax"
      ? "transfers"
      : format === "bookkeeping"
        ? "bookkeeping"
        : "transactions";
  const suffix =
    complete === false
      ? "_incomplete"
      : complete === null && !json
        ? "_unverified"
        : "";
  return {
    scanned,
    matched,
    transactions: transactions.size,
    preview,
    warning,
    complete,
    blob,
    filename: `${account}_${name}${suffix}.${json ? "json" : "csv"}`,
  };
}
