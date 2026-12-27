import config from "../../app/config";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import type { TokenBalance } from "../../app/utilities/tokens";
import { accountBalances, type Account, type Delegation } from "./balances";

type LocalToken = { contract: string; symbol: string; amount: string | number };

async function loadTokens(
  name: string,
  signal: AbortSignal,
): Promise<TokenBalance[] | null> {
  if (config.network_type === "localnet") {
    if (!Object.keys(config.endpoints.historyV2).length) return [];
    const result = await BlockchainApiManager.getV2Tokens(name, signal);
    return result.tokens.map(({ contract, symbol, amount }: LocalToken) => ({
      contract,
      currency: symbol,
      amount,
    }));
  }
  const result = await BlockchainApiManager.getBalances(name, signal);
  if (result?.account_name && result.account_name !== name) return null;
  const rows = Array.isArray(result) ? result : result?.balances;
  return Array.isArray(rows) ? rows : null;
}

async function loadDelegations(name: string, signal: AbortSignal) {
  const rows: Delegation[] = [];
  let lower_bound = "";
  const seen = new Set<string>();
  // Nodes can truncate pages early. Limit each account's time in a shared slot.
  const maxPages = 10;
  while (seen.size < maxPages && !seen.has(lower_bound)) {
    seen.add(lower_bound);
    const page = await BlockchainApiManager.getTableRows(
      { code: "eosio", scope: name, table: "delband", lower_bound, limit: 500 },
      signal,
    ).catch(() => null);
    if (!Array.isArray(page?.rows)) break;
    rows.push(...page.rows);
    if (!page.more) return { rows };
    if (!page.next_key || !page.rows.length) break;
    lower_bound = page.next_key;
  }
  return { rows, more: true };
}

// Share slots across list edits, refreshes and remounts. Each account makes at
// most two simultaneous reads after the account itself has been verified.
const waiting: Array<() => void> = [];
let active = 0;
export async function loadAccount(name: string, signal: AbortSignal) {
  if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;
  try {
    signal.throwIfAborted();
    const account: Account = await BlockchainApiManager.getAccount(
      name,
      signal,
    );
    if (account?.account_name !== name)
      throw new Error("Invalid account response");
    signal.throwIfAborted();
    const [delegations, tokens] = await Promise.all([
      loadDelegations(name, signal),
      loadTokens(name, signal).catch(() => null),
    ]);
    signal.throwIfAborted();
    return accountBalances(account, delegations, tokens);
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}
