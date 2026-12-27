import type { ParseKeys } from "i18next";

import type { BuiltAuthority } from "../utilities/authority";
import type { ContractField } from "../utilities/contract-action";

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type HyperionReceipt = {
  receiver?: string;
  global_sequence?: number | string;
};

export type HyperionAction = {
  trx_id?: string;
  block_num?: number | string;
  timestamp?: string;
  "@timestamp"?: string;
  act?: {
    account?: string;
    name?: string;
    authorization?: { actor?: string; permission?: string }[];
    data?: Record<string, unknown>;
  };
  receipts?: HyperionReceipt[];
  cpu_usage_us?: number | string;
  net_usage_words?: number | string;
  global_sequence?: number | string;
  action_ordinal?: number | string;
  creator_action_ordinal?: number | string;
  action_ordinals?: number[];
  account_ram_deltas?: unknown[];
  [key: string]: unknown;
};

export type HyperionTransactionResponse = {
  executed?: boolean;
  pending?: boolean;
  status?: string;
  error?: unknown;
  trx_id?: string;
  actions?: HyperionAction[];
  total?: { value?: number };
};

export type HyperionActionsResponse = {
  actions?: HyperionAction[];
  error?: unknown;
  total?: number | { value?: number; relation?: string };
};

export type ChainAction = {
  account: string;
  name: string;
  authorization?: { actor: string; permission: string }[];
  data?: Record<string, unknown>;
};

export type WalletTransaction = {
  type?: string;
  account?: { account: string | null; permission: string };
  actions: (ChainAction & {
    actionStruct?: { fields: ContractField[] };
  })[];
  requested_approvals?: { level: { actor: string; permission: string } }[];
};

export type TransactionAlert = {
  type: "success" | "error" | "warning" | "info";
  stage?:
    | "signing"
    | "broadcasting"
    | "submitted"
    | "confirmed"
    | "finalityUnknown"
    | "irreversible"
    | "rejected"
    | "failed"
    | "unknown";
  message: string | { key: ParseKeys; block?: number };
  transactionId?: string;
  walletTransaction?: WalletTransaction | null;
} | null;

export type WalletBalance = {
  contract: string;
  decimals: number;
  currency: string;
  amount: string;
};

export type WalletAccount = {
  account: {
    account_name: string;
    core_liquid_balance?: string;
    created?: string;
    ram_quota?: number;
    ram_usage?: number;
    refund_request?: {
      request_time: string;
      cpu_amount: string;
      net_amount: string;
    };
    voter_info?: {
      producers?: string[];
      proxy?: string;
      staked?: number;
      is_proxy?: number;
      unpaid_voteshare?: string | number;
      unpaid_voteshare_change_rate?: string | number;
      unpaid_voteshare_last_updated?: string;
    };
    permissions?: {
      perm_name: string;
      parent: string;
      required_auth: BuiltAuthority;
    }[];
  } | null;
  userres: TableRowsResponse | null;
  delband: TableRowsResponse | null;
  balances: WalletBalance[] | null;
  accInfo: {
    linkauth?: { code: string; type: string; requirement: string }[];
  } | null;
};

export type MultisigState = {
  mode: boolean;
  walletTransaction: WalletTransaction | null;
};

export type TableRowsResponse = {
  rows?: Record<string, unknown>[];
  more?: boolean;
  next_key?: string;
};

export type RammarketRow = {
  quote?: { balance?: string };
  base?: { balance?: string };
};

export type RammarketTableResponse = {
  rows?: RammarketRow[];
  more?: boolean;
  next_key?: string;
};

export type ChainInfo = {
  chain_id?: string;
  [key: string]: unknown;
};

// RPCs can encode integers as decimal strings. Missing usage is distinct from zero.
export const chainInteger = (value: unknown) => {
  const n =
    typeof value === "string" && /^-?\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) ? n : undefined;
};

export const toNumeric = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value) || 0;
  if (
    value &&
    typeof value === "object" &&
    "toNumber" in value &&
    typeof value.toNumber === "function"
  ) {
    return value.toNumber();
  }
  return Number(value || 0) || 0;
};
