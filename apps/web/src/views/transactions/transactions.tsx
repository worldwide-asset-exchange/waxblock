import { use, useEffect, useEffectEvent, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useSearchParams } from "react-router";

import DisplayActionData from "../../app/components/blockchain/action/display-action-data";
import ScrollableTable from "../../app/components/ui/ScrollableTable";
import { SocketContext } from "../../app/contexts/socket-context";
import { SocketContextProvider } from "../../app/contexts/socket-provider";
import { useTranslation } from "../../app/i18n";
import { getShortTrxId } from "../../app/utilities/transaction";

import "./transactions.css";

type Action = {
  account: string;
  name: string;
  authorization?: { actor: string; permission: string }[];
  data?: Record<string, unknown>;
};
type Receipt = {
  trx: string | null | { id: string; transaction?: { actions: Action[] } };
};
type Entry = { id: string; actions: Action[] };

const limit = 20;
const fields = [
  ["contract", "common.contract"],
  ["action", "common.action"],
  ["account", "common.account"],
  ["permission", "common.permission"],
  ["data", "common.data"],
] as const;
const empty = {
  contract: "",
  action: "",
  account: "",
  permission: "",
  data: "",
};

function contains(value: unknown, text: string): boolean {
  if (value !== null && typeof value === "object")
    return Object.values(value).some((item) => contains(item, text));
  return String(value).toLowerCase().includes(text);
}

function actionFilter(filters: typeof empty) {
  const contract = filters.contract.trim().toLowerCase();
  const name = filters.action.trim().toLowerCase();
  const account = filters.account.trim().toLowerCase();
  const permission = filters.permission.trim().toLowerCase();
  const data = filters.data.trim();
  const separator = data.indexOf("=");
  const path = separator > 0 ? data.slice(0, separator).trim().split(".") : [];
  const text = data
    .slice(separator + 1)
    .trim()
    .toLowerCase();
  return (action: Action) => {
    if (contract && action.account !== contract) return false;
    if (name && action.name !== name) return false;
    if (
      (account || permission) &&
      !action.authorization?.some(
        (auth) =>
          (!account || auth.actor === account) &&
          (!permission || auth.permission === permission),
      )
    )
      return false;
    let value: unknown = action.data;
    for (const key of path) {
      if (
        !value ||
        typeof value !== "object" ||
        !Object.prototype.hasOwnProperty.call(value, key)
      )
        return false;
      value = Reflect.get(value, key);
    }
    if (path.length)
      return (
        (value === null || typeof value !== "object") &&
        String(value).toLowerCase() === text
      );
    return !text || (value !== undefined && contains(value, text));
  };
}

export function TransactionFeed() {
  const { t } = useTranslation();

  const socket = use(SocketContext);
  const [paused, setPaused] = useState(false);
  const [params, setParams] = useSearchParams();
  const filters = {
    contract: params.get("contract") ?? "",
    action: params.get("action") ?? "",
    account: params.get("account") ?? "",
    permission: params.get("permission") ?? "",
    data: params.get("data") ?? "",
  };

  function setFilters(filters: typeof empty) {
    const next = new URLSearchParams(params);
    for (const [key, text] of Object.entries(filters)) {
      if (text) next.set(key, text);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  const [entries, setEntries] = useState<Entry[]>([]);
  const matches = actionFilter(filters);
  const filtered = Object.values(filters).some((value) => value.trim());

  const receive = useEffectEvent((batch: Receipt[]) => {
    if (!Array.isArray(batch)) return;
    const incoming: Entry[] = [];
    for (const receipt of batch) {
      const trx = receipt?.trx;
      if (!trx || typeof trx === "string" || !trx.id) continue;
      const actions = trx.transaction?.actions;
      if (Array.isArray(actions) && actions.length)
        incoming.push({ id: trx.id, actions });
    }
    if (!incoming.length) return;
    setEntries((previous) => {
      // Keep a recent sample for filter edits and retain sparse matches across busy blocks.
      const all = [...incoming, ...previous];
      const kept = all.slice(0, limit);
      if (!filtered) return kept;
      let count = 0;
      for (const [index, entry] of all.entries()) {
        if (!entry.actions.some(matches)) continue;
        if (index >= limit) kept.push(entry);
        if (++count === limit) break;
      }
      return kept;
    });
  });

  useEffect(() => {
    if (!socket || paused) return;
    const join = () => socket.emit("join", "transactions");
    const onTransactions = (batch: Receipt[]) => receive(batch);
    socket.on("connect", join);
    socket.on("transactions", onTransactions);
    if (socket.connected) join();
    return () => {
      socket.off("connect", join);
      socket.off("transactions", onTransactions);
      if (socket.connected) socket.emit("leave", "transactions");
    };
  }, [socket, paused]);

  const rows = entries
    .flatMap(({ id, actions }) => {
      const action = actions.find(matches);
      return action ? [{ id, action }] : [];
    })
    .slice(0, limit);

  return (
    <section className="cont_sec tab_sec live-transactions">
      <div className="feed-heading">
        <h1>{t("transactions.liveTransactions")}</h1>
        <div className="feed-controls">
          <button type="button" onClick={() => setPaused(!paused)}>
            {paused ? t("transactions.resume") : t("transactions.pause")}
          </button>
          <button
            type="button"
            disabled={!Object.values(filters).some(Boolean)}
            onClick={() => setFilters(empty)}
          >
            {t("transactions.clearFilters")}
          </button>
        </div>
      </div>
      <div className="feed-filters">
        {fields.map(([key, label]) => (
          <label key={key}>
            {t(label)}
            <input
              name={key}
              value={filters[key]}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  [key]: event.target.value,
                })
              }
            />
          </label>
        ))}
      </div>
      <ScrollableTable
        label={t("transactions.liveTransactions")}
        className="feed-table"
      >
        <table>
          <thead>
            <tr>
              <th>{t("common.txId")}</th>
              <th>{t("common.contract")}</th>
              <th>{t("common.action")}</th>
              <th>{t("common.authorization")}</th>
              <th>{t("common.data")}</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && (
              <tr>
                <td colSpan={5}>
                  {paused
                    ? t("transactions.pausedNoMatchingTransactions")
                    : filtered
                      ? t("transactions.waitingForMatchingTransactions")
                      : t("transactions.waitingForLiveTransactions")}
                </td>
              </tr>
            )}
            {rows.map(({ id, action }) => (
              <tr key={id}>
                <td>
                  <Link to={`/transaction/${id}`}>{getShortTrxId(id)}</Link>
                </td>
                <td>
                  <Link to={`/account/${action.account}`}>
                    {action.account}
                  </Link>
                </td>
                <td>{action.name}</td>
                <td>
                  {action.authorization?.length
                    ? action.authorization.map(({ actor, permission }) => (
                        <div
                          className="feed-authorization"
                          key={`${actor}@${permission}`}
                        >
                          <Link to={`/account/${actor}`}>
                            <span className="type">{actor}</span>
                          </Link>
                          <span className="type">{permission}</span>
                        </div>
                      ))
                    : "—"}
                </td>
                <td>
                  <DisplayActionData action={action} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollableTable>
    </section>
  );
}

export default function Transactions() {
  const { t } = useTranslation();

  return (
    <SocketContextProvider>
      <Helmet>
        <title>{t("transactions.liveTransactionsWaxExplorer")}</title>
      </Helmet>
      <TransactionFeed />
    </SocketContextProvider>
  );
}
