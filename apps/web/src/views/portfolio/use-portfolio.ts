import { useEffect, useState } from "react";

import config from "../../app/config";
import { accountError } from "../wallet/use-wallet-form";

export type Entry = { name: string; label: string };
type SavedPortfolio = { accounts: Entry[]; hidden: boolean };

export function portfolioKey() {
  return "waxblock.portfolio." + config.network_type + "." + config.chain_id;
}

export function newAccountNames(accounts: Entry[], names: string[]) {
  const existing = new Set(accounts.map(({ name }) => name));
  return [...new Set(names.map((name) => name.trim().toLowerCase()))].filter(
    (name) => !accountError(name) && !existing.has(name),
  );
}

function readPortfolio(key: string): SavedPortfolio {
  const accounts: Entry[] = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    // Earlier lists contained just account names.
    const entries = Array.isArray(saved) ? saved : saved?.accounts;
    const seen = new Set<string>();
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        const raw = typeof entry === "string" ? entry : entry?.name;
        if (typeof raw !== "string") continue;
        const name = raw.trim().toLowerCase();
        if (accountError(name) || seen.has(name)) continue;
        seen.add(name);
        accounts.push({
          name,
          label:
            typeof entry.label === "string"
              ? entry.label.trim().slice(0, 40)
              : "",
        });
      }
    }
    return { accounts, hidden: saved?.hidden === true };
  } catch {
    return { accounts, hidden: false };
  }
}

export function usePortfolio() {
  const key = portfolioKey();
  const [portfolio, setPortfolio] = useState(() => readPortfolio(key));
  const [storageError, setStorageError] = useState(false);
  const [removed, setRemoved] = useState<Entry | null>(null);
  const { accounts, hidden } = portfolio;

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      setPortfolio(readPortfolio(key));
      setRemoved(null);
      setStorageError(false);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  function save(next: SavedPortfolio) {
    setPortfolio(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function add(names: string[]) {
    const fresh = newAccountNames(accounts, names);
    if (!fresh.length && !storageError) return 0;
    if (removed && fresh.includes(removed.name)) setRemoved(null);
    save({
      hidden,
      accounts: accounts.concat(fresh.map((name) => ({ name, label: "" }))),
    });
    return fresh.length;
  }

  function remove(account: Entry) {
    setRemoved(account);
    save({
      hidden,
      accounts: accounts.filter((entry) => entry.name !== account.name),
    });
  }

  function undo() {
    if (!removed) return;
    save({ hidden, accounts: [...accounts, removed] });
    setRemoved(null);
  }

  function rename(name: string, label: string) {
    save({
      hidden,
      accounts: accounts.map((entry) =>
        entry.name === name ? { name, label } : entry,
      ),
    });
  }

  return {
    accounts,
    hidden,
    storageError,
    removed,
    add,
    remove,
    undo,
    rename,
    togglePrivacy: () => save({ accounts, hidden: !hidden }),
  };
}

export type PortfolioState = ReturnType<typeof usePortfolio>;
