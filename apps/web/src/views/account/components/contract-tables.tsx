import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  Minimize2,
  RefreshCw,
  SlidersHorizontal,
  Table2,
} from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import AutocompleteInput from "../../../app/components/ui/AutocompleteInput";
import config from "../../../app/config";
import { useTranslation, translate } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { ContractPicker } from "./contract-controls";
import ContractRows from "./contract-rows";

type TableParams = {
  code: string;
  table: string;
  scope: string;
  lower_bound: string;
  upper_bound: string;
  limit: number;
  reverse: boolean;
};

type TablePage = {
  rows: Record<string, unknown>[];
  more?: boolean;
  next_key?: string | number;
};

function nextCursor(page: TablePage, cursors: string[]) {
  const key = page.next_key;
  if (!page.more || (typeof key !== "string" && !Number.isSafeInteger(key)))
    return;
  const cursor = String(key);
  if (cursor.trim() && !cursors.includes(cursor)) return cursor;
}

type TableProps = {
  names: string[];
  account: string;
  table: string;
};

export default function ContractTables(props: TableProps) {
  const { t } = useTranslation();

  const [search] = useSearchParams();
  const [expanded, setExpanded] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef<{
    pageY: number;
    results: HTMLElement | null;
    left: number;
    top: number;
    expandedLeft?: number;
    expandedTop?: number;
  } | null>(null);

  function expand() {
    const results =
      workspaceRef.current.querySelector<HTMLElement>(".contract-results");
    previousRef.current = {
      pageY: window.scrollY,
      results,
      left: results?.scrollLeft ?? 0,
      top: results?.scrollTop ?? 0,
    };
    setExpanded(true);
  }

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    const previous = previousRef.current;
    if (!previous) return;
    const { results } = previous;
    if (!expanded) {
      window.scrollTo(0, previous.pageY);
      // Restore offsets clamped by the larger viewport unless the user scrolled.
      if (results?.isConnected) {
        if (results.scrollLeft === previous.expandedLeft)
          results.scrollLeft = previous.left;
        if (results.scrollTop === previous.expandedTop)
          results.scrollTop = previous.top;
      }
      previousRef.current = null;
      const focus =
        workspace.querySelector<HTMLElement>(".expand-table") ??
        workspace.querySelector<HTMLElement>(".contract-picker button");
      focus?.focus({ preventScroll: true });
      return;
    }
    previous.expandedLeft = results?.scrollLeft;
    previous.expandedTop = results?.scrollTop;
    workspace
      .querySelector<HTMLElement>(".collapse-table")
      ?.focus({ preventScroll: true });
    const compact = window.matchMedia("(max-width: 1027px)");
    const collapse = () => setExpanded(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !workspace.querySelector(
          'dialog[open], [aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"]',
        )
      )
        collapse();
    };
    compact.addEventListener("change", collapse);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      compact.removeEventListener("change", collapse);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  return (
    <div ref={workspaceRef} className={expanded ? "expanded-table" : undefined}>
      {expanded && (
        <div className="expanded-table-heading">
          <h3>
            <Table2 size={19} aria-hidden="true" /> {props.account}{" "}
            <span>/</span> {props.table}
          </h3>
          <button
            type="button"
            className="collapse-table"
            onClick={() => setExpanded(false)}
          >
            <Minimize2 size={16} aria-hidden="true" />{" "}
            {t("account.collapseTable")}
          </button>
        </div>
      )}
      <TableQuery
        key={search.toString()}
        {...props}
        onExpand={expanded ? undefined : expand}
      />
    </div>
  );
}

function TableQuery({
  account,
  table,
  names,
  onExpand,
}: TableProps & {
  onExpand?: () => void;
}) {
  const { t } = useTranslation();

  const [search] = useSearchParams();
  const navigate = useNavigate();
  const applied = tableParameters(search, account);
  const [draft, setDraft] = useState(applied);
  const dirty = Object.keys(applied).some(
    (key) => String(draft[key]).trim() !== String(applied[key]),
  );
  const error = parameterError(draft);

  const [bounds, setBounds] = useState(
    Boolean(applied.lower_bound || applied.upper_bound),
  );
  const [version, setVersion] = useState(0);
  const scopes = useScopeSuggestions(account, table, draft.scope);
  const picker = (
    <div>
      <span className="control-label">{t("account.table")}</span>
      <ContractPicker kind="table" selected={table} names={names} />
    </div>
  );
  if (!table)
    return (
      <>
        {picker}
        <p role="alert">{t("account.theRequestedTableIsMissingFrom")}</p>
      </>
    );
  return (
    <>
      <form
        className="contract-query"
        onSubmit={(event) => {
          event.preventDefault();
          if (error) return;
          if (!dirty) {
            setDraft(applied);
            setVersion((value) => value + 1);
            return;
          }
          const params = new URLSearchParams(search);
          params.set("code", account);
          params.set("table", table);
          for (const [key, value] of Object.entries(draft))
            params.set(key, String(value).trim());
          void navigate({ search: params.toString(), hash: "contract-tables" });
        }}
      >
        {picker}
        <div>
          <label htmlFor="contract-scope">{t("account.scope")}</label>
          <AutocompleteInput
            id="contract-scope"
            value={draft.scope}
            items={scopes.data ?? []}
            defaultItems={[{ value: account }]}
            showDefaultItems
            onValueChange={(scope) => setDraft({ ...draft, scope })}
            onSelect={({ value }) => setDraft({ ...draft, scope: value })}
          />
        </div>
        <label>
          {t("account.rowsPerPage")}
          <input
            type="text"
            inputMode="numeric"
            value={draft.limit}
            aria-invalid={Boolean(error && draft.scope.trim())}
            onChange={(event) =>
              setDraft({ ...draft, limit: event.target.value })
            }
          />
        </label>
        <button
          type="button"
          aria-expanded={bounds}
          onClick={() => setBounds(!bounds)}
        >
          <SlidersHorizontal size={15} />
          {t(
            draft.lower_bound || draft.upper_bound
              ? "account.boundsSet"
              : "account.bounds",
          )}
        </button>
        <button
          type="button"
          aria-description={t("account.reverseOrder")}
          data-reverse={draft.reverse}
          onClick={() => setDraft({ ...draft, reverse: !draft.reverse })}
        >
          {draft.reverse ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
          {draft.reverse ? t("account.descending") : t("account.ascending")}
        </button>
        <button className="primary" type="submit" disabled={Boolean(error)}>
          {dirty ? (
            t("account.runQuery")
          ) : (
            <>
              <RefreshCw size={15} />
              {t("account.refreshRows")}
            </>
          )}
        </button>
        {bounds && (
          <div className="contract-bounds">
            <label>
              {t("account.lowerBound")}
              <input
                type="text"
                value={draft.lower_bound}
                onChange={(event) =>
                  setDraft({ ...draft, lower_bound: event.target.value })
                }
              />
            </label>
            <label>
              {t("account.upperBound")}
              <input
                type="text"
                value={draft.upper_bound}
                onChange={(event) =>
                  setDraft({ ...draft, upper_bound: event.target.value })
                }
              />
            </label>
          </div>
        )}
      </form>
      {error ? (
        <p role="alert">{error}</p>
      ) : dirty ? (
        <p role="status">{t("account.runTheQueryToLoadRows")}</p>
      ) : (
        <TableResults
          key={version}
          onExpand={onExpand}
          params={{
            ...applied,
            code: account,
            table,
            limit: Number(applied.limit),
          }}
        />
      )}
    </>
  );
}

function TableResults({
  params,
  onExpand,
}: {
  params: TableParams;
  onExpand?: () => void;
}) {
  const { t } = useTranslation();

  const location = useLocation();
  const link = new URL(
    location.pathname + location.search,
    window.location.origin,
  );
  for (const [key, value] of Object.entries(params))
    link.searchParams.set(key, String(value));
  link.hash = "contract-tables";
  const queryKey = ["contractTable", config.endpoints.default, params, useId()];
  const bound = params.reverse ? "upper_bound" : "lower_bound";
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isPending,
    isError,
    isFetchNextPageError,
  } = useInfiniteQuery({
    queryKey,
    gcTime: 0,
    refetchOnReconnect: false,
    initialPageParam: params[bound],
    queryFn: async ({ pageParam, signal }): Promise<TablePage> => {
      const page = await BlockchainApiManager.getTableRows(
        { ...params, [bound]: pageParam },
        signal,
      );
      if (!Array.isArray(page?.rows)) throw new Error("Invalid table response");
      return page;
    },
    getNextPageParam: (last, _pages, _cursor, cursors) =>
      nextCursor(last, cursors),
  });
  const last = data?.pages[data.pages.length - 1];
  const failed = isError && !isFetchNextPageError;

  return (
    <>
      {isPending ? (
        <p role="status">{t("account.loadingRows")}</p>
      ) : failed ? (
        <p role="alert">{t("account.unableToLoadRowsCheckThe")}</p>
      ) : (
        <ContractRows
          onExpand={onExpand}
          table={params.table}
          pages={data.pages}
          cursors={data.pageParams}
          queryLink={link.href}
        />
      )}
      {isFetchNextPageError && (
        <p role="alert">{t("account.unableToLoadMoreRowsTry")}</p>
      )}
      {!failed && last?.more && !hasNextPage && (
        <p role="status">{t("account.theNodeDidNotReturnA")}</p>
      )}
      {!failed && hasNextPage && (
        <button
          type="button"
          className="load-more"
          disabled={isFetching}
          onClick={() => void fetchNextPage({ cancelRefetch: false })}
        >
          <ChevronsDown size={16} />
          {isFetching
            ? t("account.loadingMoreRows")
            : t("account.loadMoreRows")}
        </button>
      )}
    </>
  );
}

function tableParameters(search: URLSearchParams, account: string) {
  return {
    scope: search.get("scope")?.trim() || account,
    lower_bound: search.get("lower_bound")?.trim() || "",
    upper_bound: search.get("upper_bound")?.trim() || "",
    limit: search.get("limit")?.trim() ?? "10",
    reverse: search.get("reverse") === "true",
  };
}
function useScopeSuggestions(account: string, table: string, scope: string) {
  const prefix = scope.trim().toLowerCase();
  const [debounced, setDebounced] = useState(prefix);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(prefix), 200);
    return () => clearTimeout(id);
  }, [prefix]);
  return useQuery({
    queryKey: [
      "contractScopes",
      config.endpoints.default,
      account,
      table,
      prefix,
    ],
    enabled:
      Boolean(table) &&
      prefix === debounced &&
      /^[a-z1-5.]{0,12}$/.test(prefix),
    queryFn: async ({ signal }) => {
      const result = await BlockchainApiManager.getTableByScope(
        {
          code: account,
          table,
          lower_bound: prefix,
          upper_bound: prefix.padEnd(12, "z"),
          limit: 10,
        },
        signal,
      );
      return result.rows.map((row: { scope: string }) => ({
        value: row.scope,
      }));
    },
  });
}

function parameterError({ limit, scope }: ReturnType<typeof tableParameters>) {
  if (!scope.trim()) return translate("account.enterAScope");
  if (!/^\d+$/.test(limit.trim()) || Number(limit) < 1 || Number(limit) > 1000)
    return translate("account.enterAWholeNumberFrom1");
  return "";
}
