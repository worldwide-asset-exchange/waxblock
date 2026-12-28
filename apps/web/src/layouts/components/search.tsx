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
import { translate, useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";

import "./search.css";

const mobileQuery = "(max-width: 1027px)";
const subscribeMobile = (onChange: () => void) => {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

const accountItem = (value: string) => ({
  value,
  description: translate("common.account"),
});
const examples = ["eosio", "eosio.token", "eosio.vpay"];
type KeyParser = typeof import("@wharfkit/antelope").PublicKey;
const keyPrefix = /^(EOS|PUB_)/;
const isAccount = (name: string) =>
  /^[a-z1-5.]{1,12}$/.test(name) && /[a-z1-5]/.test(name);

function searchTarget(value: string, PublicKey?: KeyParser) {
  if (/^[a-f0-9]{64}$/i.test(value)) {
    return {
      value: value.toLowerCase(),
      route: "transaction",
      description: translate("common.transaction"),
    };
  }
  if (/^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 0xffffffff) {
    return { value, route: "block", description: translate("common.block") };
  }
  const name = value.toLowerCase().replace(/^@/, "");
  if (isAccount(name)) return { ...accountItem(name), route: "account" };
  if (PublicKey && keyPrefix.test(value)) {
    try {
      PublicKey.from(value);
      return {
        value,
        route: "key",
        description: translate("common.publicKey"),
      };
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
  const { t } = useTranslation();

  const { target, keyParser, checkingKey, keyLoadFailed, loadKeyParser } =
    useSearchTarget(query);
  const prefix =
    target?.route === "account" && !query.startsWith("@") ? target.value : "";

  let results: Suggestions;
  if (!query) {
    results = { items: examples.map(accountItem) };
  } else if (checkingKey) {
    results = {
      items: [],
      status: keyLoadFailed
        ? t("navigation.publicKeyValidationUnavailableTryAgain")
        : t("navigation.checkingPublicKey"),
    };
  } else if (!target) {
    results = {
      items: [],
      status: keyPrefix.test(query)
        ? t("navigation.invalidKey")
        : t("navigation.searchHint"),
    };
  } else if (prefix) {
    results = suggestions ?? {
      items: [],
      status: t("navigation.searchingAccounts"),
    };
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
  const { t } = useTranslation();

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
              ? t("navigation.noMatchingAccounts")
              : t("navigation.suggestionsUnavailable"),
          });
        }
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, prefix, t]);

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
      <search className={open ? "search_box active" : "search_box"}>
        <AutocompleteInput
          id="dropdownMenuSearch"
          name="dropdownMenuSearch"
          inputRef={inputRef}
          label={t("navigation.searchLabel")}
          placeholder={t("navigation.searchPlaceholder")}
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
              aria-label={t("navigation.closeSearch")}
            />
          )}
        </AutocompleteInput>
      </search>
      {mobile && (
        <button
          type="button"
          ref={triggerRef}
          className="open_search"
          aria-label={t("navigation.openSearch")}
          aria-expanded={open}
          aria-controls="dropdownMenuSearch"
          onClick={() => changeOpen(true)}
        />
      )}
    </>
  );
};

export default Search;
