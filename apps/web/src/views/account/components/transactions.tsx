import { useQuery } from "@tanstack/react-query";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import React, { useState } from "react";
import Skeleton from "react-loading-skeleton";
import { useLocation, useNavigate, useParams } from "react-router";

import { TableHead } from "../../../app/components/table-parts";
import DateRangeFilter from "../../../app/components/ui/DateRangeFilter";
import HelpButton from "../../../app/components/ui/HelpButton";
import Icon from "../../../app/components/ui/Icon";
import Pagination from "../../../app/components/ui/Pagination";
import useBlockFinality, {
  finalityLabel,
} from "../../../app/hooks/useBlockFinality";
import { useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import {
  CONTRACT_UPDATE_FILTER,
  decrementDecimalString,
  getContractUpdateAccount,
  getV2ActionSearchText,
  getV2ActionsPageRequest,
  HYPERION_RESULT_WINDOW,
  HYPERION_WINDOW_BOUNDARY_SKIP,
  isV2ActionAllowedBySpamFilter,
  isV2SmallIncomingTransfer,
} from "../../../app/services/historyAdapters";
import { unixSeconds } from "../../../app/utilities/date";
import ActivityRow from "./activity-row";

const itemsPerPage = 100;
function historyRequest(params, filters) {
  const queryParams: Record<string, string> = {};
  if (filters.date.start) {
    queryParams.after = filters.date.start;
  }
  if (filters.date.end) {
    queryParams.before = filters.date.end;
  }

  const actionFilters = [];

  if (filters.actions.receive_token) {
    queryParams["transfer.to"] = params.account;
  }
  if (filters.actions.send_token) {
    queryParams["transfer.from"] = params.account;
  }
  if (filters.actions.contract) {
    actionFilters.push(CONTRACT_UPDATE_FILTER);
  }
  if (filters.actions.account) {
    actionFilters.push(
      "eosio:newaccount,eosio.msig:approve,eosio.msig:propose,eosio.msig:cancel,eosio.msig:exec,eosio:linkauth,eosio:unlinkauth,eosio:updateauth,eosio:deleteauth",
    );
  }
  if (filters.actions.resource) {
    actionFilters.push(
      "eosio:delegatebw,eosio:undelegatebw,eosio:buyrambytes,eosio:sellrambytes,eosio:sellram,eosio:buyram",
    );
  }
  if (filters.actions.producer) {
    actionFilters.push("eosio:claimrewards,eosio:regproducer,eosio:unregprod");
  }
  if (filters.actions.vote) {
    actionFilters.push("eosio:voteproducer,eosio:vote,eosio:unvote");
  }

  const direction = filters.actions.receive_token || filters.actions.send_token;
  const code = filters.contract.code || filters.token;
  const name = filters.contract.action || (direction ? "transfer" : null);
  if (
    (filters.token && code !== filters.token) ||
    (direction && name !== "transfer")
  )
    return null;
  // Hyperion ORs pairs. Narrow the category union before sending it.
  if (actionFilters.length) {
    const pairs = actionFilters
      .join(",")
      .split(",")
      .filter((pair) => {
        const [contract, action] = pair.split(":");
        return (!code || code === contract) && (!name || name === action);
      });
    if (!pairs.length) return null;
    queryParams.filter = pairs.join(",");
    if (
      filters.actions.contract &&
      pairs.length === 1 &&
      CONTRACT_UPDATE_FILTER.split(",").includes(pairs[0])
    )
      queryParams["act.authorization.actor"] = params.account;
  } else if (code || name)
    queryParams.filter = [code || "*", name || "*"].join(":");
  return queryParams;
}

function useHistoryPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(search);
  const pageNumber = Number(searchParams.get("page"));
  const page =
    Number.isSafeInteger(pageNumber * itemsPerPage) &&
    Number.isInteger(pageNumber) &&
    pageNumber > 0
      ? pageNumber - 1
      : 0;
  const updatePageSearchParam = (nextPage: number) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextPage <= 0) nextParams.delete("page");
    else nextParams.set("page", String(nextPage + 1));
    navigate({ search: nextParams.toString(), hash });
  };

  return { page, updatePageSearchParam };
}
const Transactions = ({ balances, compact }) => {
  const { t } = useTranslation();

  const filterDialogRef = React.useRef<HTMLDialogElement>(null);
  const historyStartRef = React.useRef<HTMLDivElement>(null);
  const params = useParams();
  const initialFilters = {
    hideSmallTransfers: false,
    hideSpam: true,
    date: { start: null, end: null },
    actions: {
      receive_token: false,
      send_token: false,
      contract: false,
      account: false,
      resource: false,
      producer: false,
      vote: false,
    },
    token: null,
    token_search: "",
    token_balance: null,
    contract: { code: null, action: null },
    search: "",
  };

  const initialSettings = {
    smallTransfersThreshold: 0.001,
    spamActions: [],
    datesInUtc: false,
  };

  const [filters, setFilters] = useState(initialFilters);
  const [contractInput, setContractInput] = useState("");
  const [actionInput, setActionInput] = useState("");
  const [tokenFilterOpen, setTokenFilterOpen] = useState(false);

  const [settings, setSettings] = useState(initialSettings);

  const [resetVersion, setResetVersion] = useState(0);
  const { page, updatePageSearchParam } = useHistoryPage();
  const request = historyRequest(params, filters);
  const {
    data: actions,
    isPending,
    isFetching,
    refetch,
    isError,
  } = useActionHistory(
    params.account,
    request,
    page,
    filters.token_balance?.currency,
  );
  const pageCount = Math.ceil((actions?.totalValue ?? 0) / itemsPerPage);

  const changeFilters = (
    change: React.SetStateAction<typeof initialFilters>,
  ) => {
    const next = typeof change === "function" ? change(filters) : change;
    setFilters(next);
    if (
      page &&
      ["actions", "contract", "date", "token_balance"].some(
        (key) => next[key] !== filters[key],
      )
    )
      updatePageSearchParam(0);
  };

  const code = contractInput.trim().replace(/^\*$/, "");
  const actionName = actionInput.trim().replace(/^\*$/, "");
  const invalidName = [code, actionName].some(
    (name) => !/^[a-z1-5.]{0,12}[a-j1-5.]?$/.test(name),
  );
  const dirty =
    code !== (filters.contract.code || "") ||
    actionName !== (filters.contract.action || "");
  const applyContract = () => {
    if (invalidName) return;
    setContractInput(code);
    setActionInput(actionName);
    if (dirty)
      changeFilters({ ...filters, contract: { code, action: actionName } });
  };
  const resetFilters = () => {
    changeFilters(initialFilters);
    setResetVersion((v) => v + 1);
    setSettings(initialSettings);
    setContractInput("");
    setActionInput("");
    setTokenFilterOpen(false);
  };

  const filterCount = [
    ...Object.values(filters.actions),
    filters.contract.code || filters.contract.action,
    filters.date.start || filters.date.end,
    filters.token,
    filters.hideSmallTransfers,
    filters.hideSpam,
    filters.search.trim(),
  ].filter(Boolean).length;

  const changePage = (next: number) => {
    updatePageSearchParam(next);
    historyStartRef.current?.scrollIntoView?.({ block: "start" });
  };

  const pagination = request && (
    <HistoryPagination
      pageCount={pageCount}
      page={page}
      actions={actions}
      itemsPerPage={itemsPerPage}
      compact={compact}
      changePage={changePage}
    />
  );
  const rows = useActivityRows({ actions, params, filters, settings, compact });
  const resetButton = (
    <button
      type="button"
      aria-label={t("account.resetFilters")}
      onClick={resetFilters}
    >
      <Icon name="x" /> {t("account.reset")}
    </button>
  );
  const filterFields = (
    <div className="filter_row">
      <ActionFilters filters={filters} changeFilters={changeFilters} />
      <ContractFilter
        invalidName={invalidName}
        dirty={dirty}
        applyContract={applyContract}
        applied={filters.contract}
        contractInput={contractInput}
        setContractInput={setContractInput}
        actionInput={actionInput}
        setActionInput={setActionInput}
        changeFilters={changeFilters}
      />
      <div className="filter_box">
        <h4>{t("account.dateFilter")}</h4>
        <div className="date_filter">
          <DateRangeFilter
            key={[resetVersion, filters.date.start, filters.date.end].join("/")}
            value={filters.date}
            onChange={(date) =>
              changeFilters((filters) => ({
                ...filters,
                date,
              }))
            }
          />
        </div>
      </div>
      <TokenFilter
        tokenFilterOpen={tokenFilterOpen}
        setTokenFilterOpen={setTokenFilterOpen}
        filters={filters}
        changeFilters={changeFilters}
        balances={balances}
      />
      <DisplayFilters
        settings={settings}
        setSettings={setSettings}
        filters={filters}
        changeFilters={changeFilters}
      />
    </div>
  );

  return (
    <>
      <div className="filter_sec">
        <div className="activity-controls">
          {compact ? (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-controls="activity-filters"
              onClick={() => filterDialogRef.current?.showModal()}
            >
              <Icon name="filter" />{" "}
              {t("account.filterCount", { count: filterCount })}
            </button>
          ) : (
            <strong>{t("account.filterCount", { count: filterCount })}</strong>
          )}
          {!compact && resetButton}
          <button
            type="button"
            aria-label={t("account.refreshActions")}
            aria-busy={isFetching}
            disabled={isFetching || !request}
            onClick={() => void refetch()}
          >
            <Icon name="refresh" /> {t("common.refresh")}
          </button>
        </div>
        {compact ? (
          <dialog
            ref={filterDialogRef}
            id="activity-filters"
            aria-label={t("account.transactionFilters")}
          >
            <div className="activity-controls">
              <strong>
                {t("account.filterCount", { count: filterCount })}
              </strong>
              {resetButton}
              <button
                type="button"
                disabled={invalidName}
                onClick={() => {
                  applyContract();
                  filterDialogRef.current?.close();
                }}
              >
                {t("account.done")}
              </button>
            </div>
            {filterFields}
          </dialog>
        ) : (
          <div id="activity-filters">{filterFields}</div>
        )}
      </div>

      <HistoryResults
        historyStartRef={historyStartRef}
        isFetching={isFetching}
        compact={compact}
        page={page}
        pagination={pagination}
        isError={isError}
        isPending={isPending && !!request}
        conflict={!request}
        hiddenRows={!!actions?.actions.length}
        rows={rows}
      />
    </>
  );
};

export default Transactions;

function useActivityRows({ actions, params, filters, settings, compact }) {
  const { t } = useTranslation();

  const { sortAction, filterAction } = historyFilters({
    filters,
    params,
    settings,
  });
  const visibleActions =
    actions?.actions.filter(filterAction).sort(sortAction) ?? [];
  const finality = useBlockFinality(
    visibleActions.map((action) => action.trx_id && action.block_num),
  );
  const rows = visibleActions.map((action, index) => (
    <ActivityRow
      key={[
        action.trx_id,
        action.global_sequence ?? action.action_ordinal,
        action.global_sequence == null ? index : "",
      ].join("-")}
      action={action}
      accountName={params.account}
      datesInUtc={settings.datesInUtc}
      compact={compact}
      status={
        finality[index] !== "Irreversible" &&
        finality[index] !== "Checking finality" ? (
          <HelpButton
            label={t("account.transactionFinality")}
            description={finalityLabel(finality[index])}
          >
            {finality[index] === "Pending irreversibility" ? (
              <Icon name="clock" color="#ffa724" />
            ) : (
              <Icon name="help" />
            )}
          </HelpButton>
        ) : null
      }
    />
  ));

  return rows;
}
function ActionFilters({ filters, changeFilters }) {
  const { t } = useTranslation();

  return (
    <div className="filter_box">
      <h4>{t("account.categoryActionFilter")}</h4>
      <div className="cat_btns">
        {Object.entries({
          receive_token: t("account.receiveToken"),
          send_token: t("account.sendToken"),
          contract: t("common.contract"),
          account: t("common.account"),
          resource: "RAM / CPU / NET",
          producer: t("common.producer"),
          vote: t("common.vote"),
        }).map(([key, label]) => (
          <input
            type="button"
            key={key}
            value={label}
            aria-pressed={filters.actions[key]}
            className={filters.actions[key] ? "active" : ""}
            onClick={() =>
              changeFilters((previous) => ({
                ...previous,
                actions: {
                  ...(key === "receive_token" || key === "send_token"
                    ? {
                        contract: false,
                        account: false,
                        resource: false,
                        producer: false,
                        vote: false,
                      }
                    : previous.actions),
                  receive_token: false,
                  send_token: false,
                  [key]: !previous.actions[key],
                },
              }))
            }
          />
        ))}
      </div>
    </div>
  );
}

function TokenFilter({
  tokenFilterOpen,
  setTokenFilterOpen,
  filters,
  changeFilters,
  balances,
}) {
  const { t } = useTranslation();

  return (
    <div className="filter_box">
      <h4>{t("account.tokenFilter")}</h4>
      {filters.token && <p>{t("account.filterScope")}</p>}
      <div className="token_filter">
        <button
          type="button"
          className="search_token_btn"
          aria-expanded={tokenFilterOpen}
          onClick={() => {
            setTokenFilterOpen((open) => !open);
            changeFilters({ ...filters, token_search: "" });
          }}
        >
          <Icon name="filter" />
          {!filters.token_balance
            ? t("account.allTokens")
            : `${filters.token_balance.currency} ${filters.token_balance.contract}`}
        </button>
        {tokenFilterOpen && (
          <div className="search_box active">
            <div className="autocomplete" style={{ width: "100%" }}>
              <input
                id="tokenInput"
                aria-label={t("account.findToken")}
                type="text"
                name="id"
                autoComplete="off"
                value={filters.token_search}
                onChange={(e) => {
                  changeFilters((filters) => ({
                    ...filters,
                    token_search: e.target.value.toLowerCase(),
                  }));
                }}
              />
              <div className="autocomplete-items">
                <button
                  type="button"
                  onClick={() => {
                    changeFilters((filters) => ({
                      ...filters,
                      token: null,
                      token_search: "",
                      token_balance: null,
                    }));
                    setTokenFilterOpen(false);
                  }}
                >
                  {t("account.allTokens")}
                </button>
                {balances &&
                  balances.balances &&
                  [...balances.balances]
                    .sort((a, b) => (a.currency > b.currency ? 1 : -1))
                    //.filter((balance) => balance.amount > 0)
                    .filter((balance) => {
                      if (
                        [" ", balance.currency, balance.contract]
                          .join(" ")
                          .toLowerCase()
                          .indexOf(filters.token_search.toLowerCase()) === -1
                      ) {
                        return false;
                      }
                      return true;
                    })
                    .map((balance) => (
                      <button
                        type="button"
                        key={`${balance.contract}:${balance.currency}`}
                        onClick={() => {
                          changeFilters((filters) => ({
                            ...filters,
                            token: balance.contract,
                            token_search: "",
                            token_balance: balance,
                          }));
                          setTokenFilterOpen(false);
                        }}
                      >
                        {balance.currency} {balance.contract}
                      </button>
                    ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DisplayFilters({ settings, setSettings, filters, changeFilters }) {
  const { t } = useTranslation();

  return (
    <>
      <div className="filter_box">
        <h4>{t("account.actionSettings")}</h4>
        <div className="action_settings">
          <div className="checkbox">
            <input
              type="checkbox"
              className="check_input"
              id="dates-in-utc"
              checked={settings.datesInUtc}
              onChange={(el) => {
                setSettings({
                  ...settings,
                  datesInUtc: el.target.checked,
                });
              }}
            />
            <label className="check_label" htmlFor="dates-in-utc">
              {t("account.datesInUtc")}
            </label>
          </div>
          <div className="checkbox">
            <input
              type="checkbox"
              className="check_input"
              id="hide-small-balances"
              checked={filters.hideSmallTransfers}
              onChange={(el) => {
                changeFilters((filters) => ({
                  ...filters,
                  hideSmallTransfers: el.target.checked,
                }));
              }}
            />
            <label className="check_label" htmlFor="hide-small-balances">
              {t("account.hideSmallTransfers")}
            </label>
          </div>
          <div className="checkbox">
            <input
              type="checkbox"
              className="check_input"
              id="hide-spam"
              checked={filters.hideSpam}
              onChange={(el) => {
                changeFilters((filters) => ({
                  ...filters,
                  hideSpam: el.target.checked,
                }));
              }}
            />
            <label className="check_label" htmlFor="hide-spam">
              {t("account.hideSpam")}
            </label>
          </div>
        </div>
      </div>
      <div className="filter_box">
        <div className="memo">
          <input
            type="search"
            placeholder={t("account.searchThisPage")}
            aria-label={t("account.searchThisPage")}
            value={filters.search}
            onChange={(el) => {
              changeFilters((filters) => ({
                ...filters,
                search: el.target.value,
              }));
            }}
          />
        </div>
      </div>
    </>
  );
}
function useActionHistory(
  account: string,
  request: Record<string, string> | null,
  page: number,
  currency?: string,
) {
  const boundsRef = React.useRef({
    key: "",
    values: new Map<number, string>(),
  });
  const query = useQuery({
    queryKey: ["actions", account, request, currency, page],
    enabled: !!request,
    queryFn: async ({ signal }) => {
      const key = JSON.stringify([account, request, currency]);
      if (boundsRef.current.key !== key)
        boundsRef.current = { key, values: new Map() };
      const windows = boundsRef.current.values;
      const load = async (params) => {
        signal.throwIfAborted();
        const result = await BlockchainApiManager.getV2Actions(account, {
          sort: "desc",
          track: true,
          ...request,
          ...params,
        });
        signal.throwIfAborted();
        if (!Array.isArray(result?.actions) || result.error)
          throw new Error("Invalid history response");
        const total = result.total;
        const value = typeof total === "number" ? total : total?.value;
        return {
          actions: result.actions,
          totalValue:
            Number.isSafeInteger(value) &&
            value >= 0 &&
            total?.relation !== "gte"
              ? value
              : null,
        };
      };

      // Only deep pages need a total in advance to choose the ascending tail.
      const totalValue =
        page * itemsPerPage >= HYPERION_RESULT_WINDOW
          ? (await load({ limit: 1, skip: 0 })).totalValue
          : null;
      const plan = getV2ActionsPageRequest({
        page,
        itemsPerPage,
        totalResults: totalValue,
        after: request.after,
        before: request.before,
      });
      if (!plan) return { actions: [], totalValue };

      let upper: string | undefined;
      for (let index = 1; index <= (plan.windowIndex ?? 0); index++) {
        const cached = windows.get(index);
        if (cached) {
          upper = cached;
          continue;
        }
        const boundary = await load({
          limit: 1,
          skip: HYPERION_WINDOW_BOUNDARY_SKIP,
          ...(upper && { global_sequence: "0-" + upper }),
        });
        if (!boundary.actions.length) return { actions: [], totalValue };
        const sequence = boundary.actions[0].global_sequence;
        if (
          !/^\d+$/.test(String(sequence)) ||
          (typeof sequence === "number" && !Number.isSafeInteger(sequence))
        )
          throw new Error("Invalid history boundary");
        upper = decrementDecimalString(String(sequence));
        if (!upper) return { actions: [], totalValue };
        windows.set(index, upper);
      }
      const result = await load({
        limit: plan.limit,
        skip: plan.skip,
        sort: plan.sort,
        ...(plan.after && { after: plan.after }),
        ...(upper && { global_sequence: "0-" + upper }),
      });
      return {
        actions: plan.reverseResults
          ? [...result.actions].reverse()
          : result.actions,
        totalValue: plan.readsFullTotal
          ? (result.totalValue ?? totalValue)
          : totalValue,
      };
    },
  });
  return {
    ...query,
    data: query.isError ? undefined : query.data,
    refetch: () => {
      boundsRef.current.values.clear();
      return query.refetch();
    },
  };
}

function HistoryPagination({
  pageCount,
  page,
  actions,
  itemsPerPage,
  compact,
  changePage,
}) {
  const { t } = useTranslation();

  const unknownTotal =
    !pageCount && (page > 0 || actions?.actions.length === itemsPerPage);
  const lastPage = unknownTotal
    ? actions?.actions.length !== itemsPerPage
    : page >= pageCount - 1;
  const pagination =
    (pageCount > 1 || unknownTotal || page > 0) &&
    (compact || unknownTotal || page >= pageCount ? (
      <nav
        className="activity-pages"
        aria-label={t("account.transactionPages")}
      >
        <button
          type="button"
          aria-label={t("account.firstPage")}
          disabled={!page}
          onClick={() => changePage(0)}
        >
          <ChevronFirst aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={t("common.previousPage")}
          disabled={!page}
          onClick={() => changePage(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <span aria-live="polite">
          {pageCount > page
            ? t("account.pageOf", { page: page + 1, total: pageCount })
            : t("account.pageNumber", { page: page + 1 })}
        </span>
        <button
          type="button"
          aria-label={t("common.nextPage")}
          disabled={lastPage}
          onClick={() => changePage(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
        {!unknownTotal && (
          <button
            type="button"
            aria-label={t("account.lastPage")}
            disabled={lastPage}
            onClick={() => changePage(pageCount - 1)}
          >
            <ChevronLast aria-hidden="true" />
          </button>
        )}
      </nav>
    ) : (
      <Pagination onPageChange={changePage} pageCount={pageCount} page={page} />
    ));
  return pagination;
}

function historyFilters({ filters, params, settings }) {
  const sortAction = (rowA, rowB) => {
    return (
      unixSeconds(rowB.timestamp || rowB["@timestamp"] || 0) -
      unixSeconds(rowA.timestamp || rowA["@timestamp"] || 0)
    );
  };

  const filterAction = (action) => {
    if (
      filters.actions.receive_token &&
      action.act?.data?.to !== params.account
    )
      return false;
    if (filters.actions.send_token && action.act?.data?.from !== params.account)
      return false;
    if (filters.actions.contract) {
      const target = getContractUpdateAccount(action.act);
      if (target && target !== params.account) return false;
    }

    if (filters.token_balance) {
      const data = action.act?.data;
      const symbol =
        String(data?.symbol ?? "")
          .trim()
          .replace(/^\d+,/, "") ||
        String(data?.quantity ?? "")
          .trim()
          .split(/\s+/)[1];
      if (
        action.act?.account !== filters.token ||
        symbol !== filters.token_balance.currency
      )
        return false;
    }
    //Search
    if (filters.search) {
      const text = getV2ActionSearchText(action);

      if (
        text.toLowerCase().indexOf(filters.search.trim().toLowerCase()) === -1
      ) {
        return false;
      }
    }
    //Small transfers check
    if (filters.hideSmallTransfers) {
      if (
        isV2SmallIncomingTransfer(
          action,
          params.account,
          settings.smallTransfersThreshold,
        )
      ) {
        return false;
      }
    }

    //Spam check
    if (filters.hideSpam) {
      if (
        !isV2ActionAllowedBySpamFilter(
          action,
          params.account,
          settings.spamActions,
        )
      ) {
        return false;
      }
    }
    return true;
  };
  return { sortAction, filterAction };
}

function EmptyHistory({ conflict, hiddenRows, page }) {
  const { t } = useTranslation();

  return conflict
    ? t("account.incompatibleFilters")
    : hiddenRows
      ? t("account.hiddenByFilters")
      : page
        ? t("account.emptyPage")
        : t("account.noActionsFound");
}
function HistoryResults({
  historyStartRef,
  isFetching,
  compact,
  page,
  pagination,
  isError,
  isPending,
  conflict,
  hiddenRows,
  rows,
}) {
  const { t } = useTranslation();

  return (
    <div
      ref={historyStartRef}
      className="activity-results"
      aria-busy={isFetching}
    >
      {(!compact || page > 0) && pagination}
      {isError && <p role="alert">{t("account.loadFailed")}</p>}
      {isPending ? (
        <Skeleton count={5} height={40} />
      ) : rows.length ? (
        compact ? (
          <ul className="activity-list" aria-label={t("common.transactions")}>
            {rows}
          </ul>
        ) : (
          <div className="table_row">
            <div className="table_row_inner">
              <table>
                <TableHead
                  columns={[
                    t("common.txId"),
                    t("account.date"),
                    t("common.action"),
                    t("common.data"),
                  ]}
                />
                <tbody>{rows}</tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        !isError && (
          <p role="status">
            <EmptyHistory
              conflict={conflict}
              hiddenRows={hiddenRows}
              page={page}
            />
          </p>
        )
      )}
      {pagination}
    </div>
  );
}

function ContractFilter({
  invalidName,
  dirty,
  applyContract,
  applied,
  contractInput,
  setContractInput,
  actionInput,
  setActionInput,
  changeFilters,
}) {
  const { t } = useTranslation();

  return (
    <div className="filter_box">
      <h4>{t("account.contractActionFilter")}</h4>
      <form
        className="cont_filter"
        onSubmit={(event) => {
          event.preventDefault();
          applyContract();
        }}
      >
        <input
          type="text"
          name="contract_code"
          aria-label={t("account.contractName")}
          placeholder={t("account.contractName")}
          value={contractInput}
          onChange={(el) => {
            setContractInput(el.target.value.toLowerCase());
          }}
        />
        <input
          type="text"
          name="contract_action"
          aria-label={t("account.actionName")}
          placeholder={t("account.actionName")}
          value={actionInput}
          onChange={(el) => {
            setActionInput(el.target.value.toLowerCase());
          }}
        />
        <button type="submit" disabled={invalidName}>
          {t("account.filter")}
        </button>
        {(dirty || applied.code || applied.action) && (
          <button
            type="button"
            aria-label={t("account.clearContractAndAction")}
            onClick={() => {
              setContractInput("");
              setActionInput("");
              if (applied.code || applied.action)
                changeFilters((previous) => ({
                  ...previous,
                  contract: { code: null, action: null },
                }));
            }}
          >
            {t("common.clear")}
          </button>
        )}
      </form>
      {invalidName ? (
        <p role="alert">{t("account.nameRules")}</p>
      ) : (
        dirty && (
          <p role="status">
            {t("account.unappliedChangesCurrentFilter")} {applied.code || "*"}:
            {applied.action || "*"}
          </p>
        )
      )}
    </div>
  );
}
