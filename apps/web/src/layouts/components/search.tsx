import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useNavigate } from "react-router";

import AutocompleteInput, {
  type AutocompleteItem,
} from "../../app/components/ui/AutocompleteInput";
import BlockchainApiManager from "../../app/services/blockchainApiManager";

import "./search.css";

const mobileQuery = "(max-width: 1027px)";
const subscribeMobile = (onChange: () => void) => {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

const accountItem = (value: string) => ({ value, description: "Account" });
const examples = ["eosio", "eosio.token", "eosio.vpay"].map(accountItem);
type KeyParser = typeof import("@wharfkit/antelope").PublicKey;
const keyPrefix = /^(EOS|PUB_)/;
const isAccount = (name: string) =>
  /^[a-z1-5.]{1,12}$/.test(name) && /[a-z1-5]/.test(name);

function searchTarget(value: string, PublicKey?: KeyParser) {
  if (/^[a-f0-9]{64}$/i.test(value)) {
    return {
      value: value.toLowerCase(),
      route: "transaction",
      description: "Transaction",
    };
  }
  if (/^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 0xffffffff) {
    return { value, route: "block", description: "Block" };
  }
  const name = value.toLowerCase().replace(/^@/, "");
  if (isAccount(name)) return { ...accountItem(name), route: "account" };
  if (PublicKey && keyPrefix.test(value)) {
    try {
      PublicKey.from(value);
      return { value, route: "key", description: "Public key" };
    } catch {
      return;
    }
  }
}

type Suggestions = { items: AutocompleteItem[]; status?: string };

function useSearchTarget(query: string) {
  const [keyParser, setKeyParser] = useState<KeyParser>();
  const [keyLoadFailed, setKeyLoadFailed] = useState(false);
  const target = searchTarget(query, keyParser);
  const checkingKey = !target && keyPrefix.test(query) && !keyParser;
  async function loadKeyParser() {
    setKeyLoadFailed(false);
    try {
      const { PublicKey } = await import("@wharfkit/antelope");
      setKeyParser(() => PublicKey);
      return PublicKey;
    } catch {
      setKeyLoadFailed(true);
    }
  }
  return { target, keyParser, checkingKey, keyLoadFailed, loadKeyParser };
}

function useSearchResults(query: string, suggestions?: Suggestions) {
  const { target, keyParser, checkingKey, keyLoadFailed, loadKeyParser } =
    useSearchTarget(query);
  const prefix =
    target?.route === "account" && !query.startsWith("@") ? target.value : "";

  let results: Suggestions;
  if (!query) {
    results = { items: examples };
  } else if (checkingKey) {
    results = {
      items: [],
      status: keyLoadFailed
        ? "Public key validation unavailable. Try again."
        : "Checking public key…",
    };
  } else if (!target) {
    results = {
      items: [],
      status: keyPrefix.test(query)
        ? "Invalid public key. Paste the complete EOS or PUB_ key and check its capitalization."
        : "Enter an account name, block number, 64-character hexadecimal transaction ID or public key.",
    };
  } else if (prefix) {
    results = suggestions ?? { items: [], status: "Searching accounts…" };
  } else if (target.route === "account") {
    results = { items: [accountItem(query)] };
  } else if (target.route === "block" && isAccount(query)) {
    results = { items: [target, accountItem("@" + query)] };
  } else {
    results = { items: [target] };
  }

  return { prefix, results, keyParser, checkingKey, loadKeyParser };
}

const Search = () => {
  const [keywords, setKeywords] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestions>();
  const [open, setOpen] = useState(false);
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const query = keywords.trim();
  const { prefix, results, keyParser, checkingKey, loadKeyParser } =
    useSearchResults(query, suggestions);

  useLayoutEffect(() => {
    if (mobile && open) inputRef.current?.focus();
  }, [mobile, open]);

  useEffect(() => {
    if (!open || !prefix) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const { rows } = await BlockchainApiManager.getTableByScope(
          {
            code: "eosio",
            table: "userres",
            lower_bound: prefix,
            upper_bound: prefix.padEnd(12, "z"),
            limit: 10,
          },
          signal,
        );
        if (signal.aborted) return;
        if (!Array.isArray(rows)) throw new Error("Missing account rows");
        const items = rows
          .map((row) => row?.scope)
          .filter(
            (name) =>
              typeof name === "string" &&
              name.startsWith(prefix) &&
              isAccount(name),
          )
          .map(accountItem);
        // System accounts can exist without an eosio.userres row.
        if (!items.length) {
          const account = await BlockchainApiManager.getAccount(prefix, signal);
          if (signal.aborted) return;
          if (account?.account_name !== prefix)
            throw new Error("Unexpected account response");
          items.push(accountItem(prefix));
        }
        setSuggestions({ items });
      } catch (error) {
        if (!signal.aborted) {
          const missing =
            (error as { data?: { error?: { name?: string } } })?.data?.error
              ?.name === "account_query_exception";
          setSuggestions({
            items: [],
            status: missing
              ? "No matching accounts."
              : "Account suggestions unavailable. Press Enter to try the exact name or try again later.",
          });
        }
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, prefix]);

  const submissionRef = useRef(0);
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next && checkingKey) void loadKeyParser();
    if (!next) {
      submissionRef.current++;
      setSuggestions(undefined);
      if (mobile) triggerRef.current?.focus();
    }
  };

  const submit = async (value: string) => {
    let parser = keyParser;
    if (checkingKey) {
      // Enter can arrive before the parser. Ignore a dismissed or edited search.
      const id = ++submissionRef.current;
      parser = await loadKeyParser();
      if (id !== submissionRef.current || !inputRef.current) return;
      if (!parser) {
        setOpen(true);
        return;
      }
    }
    const result = searchTarget(value.trim(), parser);
    if (!result) {
      setOpen(true);
      return;
    }
    changeOpen(false);
    setKeywords("");
    navigate(`/${result.route}/${result.value}`);
  };

  return (
    <>
      <div className={open ? "search_box active" : "search_box"}>
        <AutocompleteInput
          id="dropdownMenuSearch"
          name="dropdownMenuSearch"
          inputRef={inputRef}
          label="Search accounts, blocks, transactions and public keys"
          placeholder="Account, block, TX ID or key"
          value={keywords}
          items={results.items}
          status={results.status}
          positioner={{
            className: "search-autocomplete-positioner",
            positionMethod: "fixed",
            sideOffset: 6,
          }}
          popupClassName="search-results"
          modal={mobile}
          open={open}
          onOpenChange={changeOpen}
          onValueChange={(value) => {
            submissionRef.current++;
            setKeywords(value);
            const next = value.trim();
            if (!keyParser && keyPrefix.test(next) && !searchTarget(next))
              void loadKeyParser();
            if (value.trim().toLowerCase() !== prefix)
              setSuggestions(undefined);
          }}
          onSelect={(item) => submit(item.value)}
          onSubmit={submit}
        >
          {mobile && (
            <button
              type="button"
              className="close_search"
              onClick={() => changeOpen(false)}
              aria-label="Close search"
            />
          )}
        </AutocompleteInput>
      </div>
      {mobile && (
        <button
          type="button"
          ref={triggerRef}
          className="open_search"
          aria-label="Open search"
          aria-expanded={open}
          aria-controls="dropdownMenuSearch"
          onClick={() => changeOpen(true)}
        />
      )}
    </>
  );
};

export default Search;
