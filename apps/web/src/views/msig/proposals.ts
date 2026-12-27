import { Name } from "@wharfkit/antelope";

import BlockchainApiManager from "../../app/services/blockchainApiManager";
import {
  chainInteger,
  type WalletTransaction,
} from "../../app/types/blockchain";
import { unpackProposal } from "../../app/utilities/multisig";

const code = "eosio.msig";
const pageSize = 20;
const searchPageSize = 8;

// The chain API interprets all-digit scopes as raw uint64 values before
// trying to parse them as names. Encode only those names at the RPC boundary.
function rpcScope(scope: string) {
  return /^\d+$/.test(scope) ? Name.from(scope).value.toString() : scope;
}

export function isName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(?!.*\.$)[a-z1-5.]{1,12}[a-j1-5]?$/.test(value)
  );
}

type Approval = NonNullable<
  WalletTransaction["requested_approvals"]
>[number] & { time?: string };
type Approvals = {
  requested_approvals: Approval[];
  provided_approvals: Approval[];
};

function validApprovals(entries: Approval[]) {
  return (
    Array.isArray(entries) &&
    entries.every(
      (entry) =>
        isName(entry?.level?.actor) &&
        isName(entry.level.permission) &&
        (entry.time == null || typeof entry.time === "string"),
    )
  );
}

async function exactRow(
  table: "proposal" | "approvals2",
  scope: string,
  name: string,
  signal: AbortSignal,
) {
  const result = await BlockchainApiManager.getTableRows(
    {
      code,
      scope: rpcScope(scope),
      table,
      key_type: "name",
      lower_bound: name,
      upper_bound: name,
      limit: 1,
    },
    signal,
  );
  if (!Array.isArray(result?.rows) || (!result.rows.length && result.more))
    throw new Error("Incomplete multisig lookup");
  const row = result.rows[0];
  if (result.rows.length && !isName(row?.proposal_name))
    throw new Error("Invalid multisig row");
  // Some providers return the next higher key even for a bounded lookup.
  return row?.proposal_name === name ? row : null;
}

export async function getApprovals(
  scope: string,
  name: string,
  signal: AbortSignal,
): Promise<Approvals | null> {
  const row = await exactRow("approvals2", scope, name, signal);
  if (
    row &&
    (!validApprovals(row.provided_approvals) ||
      !validApprovals(row.requested_approvals))
  )
    throw new Error("Invalid multisig approvals");
  return row;
}

function proposal(
  scope: string,
  row: { proposal_name: string; packed_transaction?: string },
) {
  const packed =
    typeof row.packed_transaction === "string"
      ? row.packed_transaction
      : undefined;
  let transaction: ReturnType<typeof unpackProposal> | undefined;
  try {
    if (packed) transaction = unpackProposal(packed);
  } catch {
    // A malformed transaction should not hide the proposal or its approvals.
  }
  return { scope, name: row.proposal_name, packed, transaction };
}

export async function getProposal(
  scope: string,
  name: string,
  signal: AbortSignal,
) {
  const row = await exactRow("proposal", scope, name, signal);
  return row ? proposal(scope, row) : null;
}

type Page = {
  proposers?: { scope: string; count: number }[];
  proposals?: ReturnType<typeof proposal>[];
  checked?: number;
  next?: string;
  incomplete: boolean;
};

export async function getProposalPage(
  scope: string,
  name: string,
  cursor: string,
  signal: AbortSignal,
): Promise<Page> {
  if (scope) {
    const result = await BlockchainApiManager.getTableRows(
      {
        code,
        scope: rpcScope(scope),
        table: "proposal",
        limit: pageSize,
        // Even name-indexed rows use uint64 next_key strings. Never round through Number.
        lower_bound: cursor,
        key_type: isName(cursor) && !/^\d+$/.test(cursor) ? "name" : "i64",
      },
      signal,
    );
    if (!Array.isArray(result?.rows)) throw new Error("Invalid proposal page");
    const proposals: Page["proposals"] = [];
    const seen = new Set<string>();
    for (const row of result.rows.slice(0, pageSize)) {
      if (!isName(row?.proposal_name) || seen.has(row.proposal_name)) continue;
      seen.add(row.proposal_name);
      proposals.push(proposal(scope, row));
    }
    const key = result.next_key;
    const next =
      result.more &&
      (isName(key) ||
        (typeof key === "string" && /^\d{1,20}$/.test(key)) ||
        (Number.isSafeInteger(key) && key >= 0))
        ? String(key)
        : undefined;
    return {
      proposals,
      next,
      incomplete:
        proposals.length !== result.rows.length ||
        (!!result.more && !next) ||
        (result.more == null && proposals.length === pageSize),
    };
  }

  // Proposal names are only indexed within a proposer. Search one bounded
  // page of scopes per user request, even when the node ignores the limit.
  const limit = name ? searchPageSize : pageSize;
  const result = await BlockchainApiManager.getTableByScope(
    { code, table: "proposal", limit, lower_bound: rpcScope(cursor) },
    signal,
  );
  if (!Array.isArray(result?.rows)) throw new Error("Invalid proposer page");
  const scopes = new Map<string, number>();
  for (const row of result.rows.slice(0, limit)) {
    const count = chainInteger(row?.count);
    if (isName(row?.scope) && count > 0) scopes.set(row.scope, count);
  }
  const next = isName(result.more) ? result.more : undefined;
  const incomplete =
    scopes.size !== result.rows.length ||
    (!!result.more && !next) ||
    (result.more == null && scopes.size === limit);
  if (!name)
    return {
      proposers: Array.from(scopes, ([scope, count]) => ({ scope, count })),
      next,
      incomplete,
    };

  const lookups = await Promise.allSettled(
    Array.from(scopes.keys(), (proposer) =>
      getProposal(proposer, name, signal),
    ),
  );
  const checked = lookups.filter(
    (result) => result.status === "fulfilled",
  ).length;
  const proposals = lookups.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
  return {
    proposals,
    checked,
    next,
    incomplete: incomplete || checked !== scopes.size,
  };
}
