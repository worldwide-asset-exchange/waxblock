import { Transaction } from "@wharfkit/antelope";

import config from "../../app/config";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import {
  HYPERION_RESULT_WINDOW,
  readHistoryPage,
} from "../../app/services/historyAdapters";
import { chainInteger, type HyperionAction } from "../../app/types/blockchain";
import { dateToISO } from "../../app/utilities/date";
import { isName } from "./proposals";

const filters = {
  executed: "eosio.msig:exec",
  cancelled: "eosio.msig:cancel",
  history: "eosio.msig:exec,eosio.msig:cancel",
};
export type HistoryStatus = keyof typeof filters;

function isRecorded(row: HyperionAction) {
  return (
    row?.act?.account === "eosio.msig" &&
    row.executed !== false &&
    (row.status == null || row.status === "executed") &&
    typeof row.trx_id === "string" &&
    /^[a-f0-9]{64}$/i.test(row.trx_id)
  );
}

function readEvent(row: HyperionAction, status: HistoryStatus) {
  const { act, trx_id: id } = row;
  if (!isRecorded(row) || (act.name !== "exec" && act.name !== "cancel"))
    return;

  // The proposal index can mark cancelled proposals as executed. Only the
  // closing action distinguishes the two, even when a name has been reused.
  const outcome = act.name === "exec" ? "executed" : "cancelled";
  if (status !== "history" && status !== outcome) return;
  const { proposer, proposal_name: name, executer, canceler } = act.data ?? {};
  const actor = act.name === "exec" ? executer : canceler;
  if (!isName(proposer) || !isName(name) || !isName(actor)) return;
  const time = row.timestamp ?? row["@timestamp"];
  const block = chainInteger(row.block_num);
  const globalSequence = chainInteger(row.global_sequence);
  const sequence =
    row.action_ordinal ?? globalSequence ?? [proposer, name, outcome].join("/");
  return {
    event:
      block > 0 && globalSequence > 0
        ? block + "-" + globalSequence
        : undefined,
    key: id + "/" + sequence,
    id,
    proposer,
    name,
    actor,
    outcome,
    timestamp: typeof time === "string" ? dateToISO(time) : undefined,
  };
}

export type HistoryEvent = NonNullable<ReturnType<typeof readEvent>>;

async function historyActions(
  filter: string,
  scope: string,
  before: number | undefined,
  skip: number,
  limit: number,
  signal: AbortSignal,
) {
  if (!Object.keys(config.endpoints.historyV2).length)
    throw new Error("No history provider");
  // Closing refunds the proposer's RAM. Filtering by authorizer instead
  // would miss actions submitted by a different executor or canceler.
  const result = await BlockchainApiManager.getV2Actions(
    undefined,
    {
      filter,
      "account_ram_deltas.account": scope || undefined,
      sort: "desc",
      track: false,
      before,
      skip,
      limit,
    },
    { signal, retries: 1 },
  );
  return readHistoryPage(result).actions;
}

export async function getHistoryPage(
  status: HistoryStatus,
  scope: string,
  name: string,
  cursor: string,
  signal: AbortSignal,
) {
  const size = name ? 100 : 20;
  const [before, skip = 0] = cursor ? cursor.split("/").map(Number) : [];
  const actions = await historyActions(
    filters[status],
    scope,
    before,
    skip,
    size + 1,
    signal,
  );
  const rows = actions.slice(0, size);
  const events = new Map<string, HistoryEvent>();
  let incomplete = actions.length > size + 1;
  let block = before;
  let offset = skip;
  for (const row of rows) {
    const height = chainInteger(row?.block_num);
    if (!height || height < 1 || (block && height > block)) {
      incomplete = true;
      continue;
    }
    // Hyperion includes the boundary block. Skip only the actions already
    // seen in that block so new blocks don't shift subsequent pages.
    offset = height === block ? offset + 1 : 1;
    block = height;
    const event = readEvent(row, status);
    if (!event || events.has(event.key)) {
      incomplete = true;
      continue;
    }
    if (scope && event.proposer !== scope) {
      // Older exec actions also billed the executor's RAM. They count
      // toward the page cursor even when this account only executed them.
      if (event.outcome !== "executed" || event.actor !== scope)
        incomplete = true;
      continue;
    }
    if (!name || event.name === name) events.set(event.key, event);
  }
  const more = actions.length > size;
  const next =
    more && block && offset + size + 1 <= HYPERION_RESULT_WINDOW
      ? block + "/" + offset
      : undefined;
  return {
    events: [...events.values()],
    next,
    incomplete: incomplete || (more && !next),
  };
}

export async function getHistoricalProposal(
  scope: string,
  name: string,
  event: string,
  signal: AbortSignal,
) {
  if (!/^[1-9]\d{0,9}-[1-9]\d{0,15}$/.test(event)) return null;
  const [block, sequence] = event.split("-").map(Number);
  const actions = await historyActions(
    "eosio.msig:propose," + filters.history,
    scope,
    block,
    0,
    100,
    signal,
  );
  const index = actions.findIndex(
    (row) =>
      chainInteger(row?.block_num) === block &&
      chainInteger(row.global_sequence) === sequence,
  );
  if (index < 0) return null;
  const close = readEvent(actions[index], "history");
  if (!close || close.proposer !== scope || close.name !== name) return null;

  // Never cross another closing action for this pair to find a proposal
  // from an older use of the name. Gaps in history can still hide a match.
  const previous = actions
    .slice(index + 1)
    .find(
      (row) =>
        row?.act?.data?.proposer === scope &&
        row.act.data.proposal_name === name,
    );
  if (
    !isRecorded(previous) ||
    previous.act.name !== "propose" ||
    !(chainInteger(previous.global_sequence) < sequence) ||
    !(chainInteger(previous.block_num) <= block)
  )
    return { close };
  const { requested, trx } = previous.act.data;
  let transaction: Transaction | undefined;
  try {
    if (
      trx &&
      typeof trx === "object" &&
      "actions" in trx &&
      Array.isArray(trx.actions) &&
      "expiration" in trx &&
      typeof trx.expiration === "string" &&
      dateToISO(trx.expiration) &&
      "ref_block_num" in trx &&
      "ref_block_prefix" in trx
    )
      transaction = Transaction.from({
        ...trx,
        expiration: trx.expiration,
        actions: trx.actions,
        ref_block_num: chainInteger(trx.ref_block_num),
        ref_block_prefix: chainInteger(trx.ref_block_prefix),
      });
  } catch {
    // Preserve the indexed action even when the provider's encoding differs.
  }
  return {
    close,
    original: { id: previous.trx_id, requested, trx, transaction },
  };
}
