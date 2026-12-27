import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";

import { LoadingRows, TableHead } from "../../app/components/table-parts";
import config from "../../app/config";
import { numberLocale, useTranslation } from "../../app/i18n";
import { formatTimestamp } from "../../app/utilities/date";
import Expiration from "./expiration";
import {
  getHistoryPage,
  type HistoryStatus,
  type HistoryEvent,
} from "./history";
import { getProposalPage } from "./proposals";

import "../../app/components/blockchain/detail-summary.css";
import "./msig.css";

type Filters = { scope: string; name: string };
type Page = Awaited<ReturnType<typeof getProposalPage>> & {
  events?: HistoryEvent[];
};

export default function ProposalResults({
  scope,
  name,
  status,
}: Filters & { status: HistoryStatus | "current" }) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const cursors: string[] = state?.msigCursors ?? [""];
  const cursor = cursors[cursors.length - 1];
  const current = status === "current";
  const endpoint = current
    ? config.endpoints.default
    : config.endpoints.historyV2;
  const { data, isLoading, isError, isPaused, refetch } = useQuery<Page>({
    queryKey: ["msig", endpoint, status, scope, name, cursor],
    queryFn: ({ signal }) =>
      current
        ? getProposalPage(scope, name, cursor, signal)
        : getHistoryPage(status, scope, name, cursor, signal),
  });
  const next = data?.next;
  const repeated = next && cursors.includes(next);
  const incomplete = data?.incomplete || repeated;
  const showEmpty = !incomplete && !isError;
  return (
    <div className="msig-results" aria-busy={isLoading}>
      {data?.checked != null && (
        <p role="status">{t("msig.checked", { count: data.checked, name })}</p>
      )}
      {isPaused && <p role="status">{t("msig.paused")}</p>}
      {(isError || incomplete) && (
        <p role="alert">
          {isError ? t("msig.unavailable") : t("msig.incomplete")}{" "}
          <button
            className="chain-button"
            type="button"
            onClick={() => void refetch()}
          >
            {t("common.retry")}
          </button>
        </p>
      )}
      {isLoading && <p role="status">{t("msig.loadingProposals")}</p>}
      {(isLoading || data) && (
        <ResultsTable
          data={data}
          scope={scope}
          name={name}
          showEmpty={showEmpty}
          current={current}
        />
      )}
      <PageLinks cursors={cursors} next={repeated ? undefined : next} />
    </div>
  );
}

function HistoryTable({
  events,
  showEmpty,
}: {
  events: HistoryEvent[];
  showEmpty: boolean;
}) {
  const { t } = useTranslation();
  if (!events.length)
    return showEmpty ? <p role="status">{t("msig.noMatches")}</p> : null;
  const columns = [
    t("msig.proposalName"),
    t("common.proposer"),
    t("common.status"),
    t("common.actor"),
    t("msig.time"),
    t("common.transaction"),
  ];
  return (
    <div className="msig-scroll">
      <table className="msig-proposals">
        <TableHead columns={columns} />
        <tbody>
          {events.map(
            ({ key, id, proposer, name, outcome, actor, timestamp, event }) => (
              <tr key={key}>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[0]}
                  </span>
                  {event ? (
                    <Link
                      to={"/msig/" + proposer + "/" + name + "?event=" + event}
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </td>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[1]}
                  </span>
                  <Link to={"/msig/" + proposer + "?status=" + outcome}>
                    {proposer}
                  </Link>
                </td>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[2]}
                  </span>
                  {outcome === "executed"
                    ? t("msig.executed")
                    : t("msig.cancelled")}
                </td>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[3]}
                  </span>
                  <Link to={"/account/" + actor}>{actor}</Link>
                </td>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[4]}
                  </span>
                  {timestamp ? (
                    <time dateTime={timestamp}>
                      {formatTimestamp(
                        timestamp,
                        "MMM d yyyy HH:mm:ss 'UTC'",
                        true,
                      )}
                    </time>
                  ) : (
                    t("common.timeUnavailable")
                  )}
                </td>
                <td>
                  <span className="msig-mobile" aria-hidden="true">
                    {columns[5]}
                  </span>
                  <Link to={"/transaction/" + id} title={id}>
                    {id.slice(0, 12)}…
                  </Link>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function PageLinks({ cursors, next }: { cursors: string[]; next?: string }) {
  const { t } = useTranslation();
  const { pathname, search, hash } = useLocation();
  if (cursors.length === 1 && !next) return null;
  return (
    <nav aria-label={t("common.pagination")} className="chain-heading">
      {cursors.length > 1 && (
        <Link
          className="chain-button"
          to={{ pathname, search, hash }}
          state={{ msigCursors: cursors.slice(0, -1) }}
        >
          {t("common.previousPage")}
        </Link>
      )}
      <span>
        {t("msig.page", {
          page: cursors.length.toLocaleString(numberLocale),
        })}
      </span>
      {next && (
        <Link
          className="chain-button"
          to={{ pathname, search, hash }}
          state={{ msigCursors: [...cursors, next] }}
        >
          {t("common.nextPage")}
        </Link>
      )}
    </nav>
  );
}

function ResultsTable({
  data,
  scope,
  name,
  showEmpty,
  current,
}: Filters & {
  data?: Page;
  current: boolean;
  showEmpty: boolean;
}) {
  const { t } = useTranslation();
  if (data?.events)
    return <HistoryTable events={data.events} showEmpty={showEmpty} />;
  if (!current) return null;
  if (data && !data.proposers?.length && !data.proposals?.length) {
    if (!showEmpty) return null;
    return (
      <p role="status">
        {scope
          ? t("msig.noProposals", { scope })
          : name
            ? t("msig.noMatches")
            : t("msig.noProposers")}
      </p>
    );
  }
  return <CurrentTable data={data} proposals={!!(scope || name)} />;
}

function CurrentTable({
  data,
  proposals,
}: {
  data?: Page;
  proposals: boolean;
}) {
  const { t } = useTranslation();
  const columns = proposals
    ? [
        t("msig.proposalName"),
        t("common.proposer"),
        t("common.actions"),
        t("msig.expires"),
      ]
    : [t("common.proposer"), t("msig.ofProposals"), t("common.proposal")];

  return (
    <div className="msig-scroll">
      <table className={proposals ? "msig-proposals" : "msig-proposers"}>
        <TableHead columns={columns} />
        <tbody>
          {!data && <LoadingRows columns={columns.length} />}
          {data?.proposers?.map(({ scope, count }) => (
            <tr key={scope}>
              <td>
                <Link to={"/account/" + scope}>{scope}</Link>
              </td>
              <td>
                <span className="msig-count">
                  {count.toLocaleString(numberLocale)}
                </span>
                <span className="msig-mobile">
                  {t("msig.proposalCount", {
                    count,
                    amount: count.toLocaleString(numberLocale),
                  })}
                </span>
              </td>
              <td>
                <Link to={"/msig/" + scope}>{t("msig.showProposals")}</Link>
              </td>
            </tr>
          ))}
          {data?.proposals?.map(({ scope, name, transaction }) => (
            <tr key={scope + "/" + name}>
              <td>
                <span className="msig-mobile" aria-hidden="true">
                  {columns[0]}
                </span>
                <Link to={"/msig/" + scope + "/" + name}>{name}</Link>
              </td>
              <td>
                <span className="msig-mobile" aria-hidden="true">
                  {columns[1]}
                </span>
                <Link to={"/msig/" + scope}>{scope}</Link>
              </td>
              <td>
                <span className="msig-mobile" aria-hidden="true">
                  {columns[2]}
                </span>
                {transaction
                  ? transaction.actions.length.toLocaleString(numberLocale)
                  : t("common.unavailable")}
              </td>
              <td>
                <span className="msig-mobile" aria-hidden="true">
                  {columns[3]}
                </span>
                <span>
                  {transaction ? (
                    <Expiration date={transaction.expiration.toDate()} />
                  ) : (
                    t("common.unavailable")
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
