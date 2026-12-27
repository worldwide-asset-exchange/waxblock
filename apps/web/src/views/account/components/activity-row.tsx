import { ArrowRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { Link } from "react-router";

import DisplayActionData from "../../../app/components/blockchain/action/display-action-data";
import {
  parseTransfer,
  type Transfer,
} from "../../../app/components/blockchain/action/parse-transfer";
import { TransferDetails } from "../../../app/components/blockchain/action/transfer";
import Icon from "../../../app/components/ui/Icon";
import { translate, useTranslation } from "../../../app/i18n";
import { getContractUpdateAccount } from "../../../app/services/historyAdapters";
import type { HyperionAction } from "../../../app/types/blockchain";
import { formatTimestamp } from "../../../app/utilities/date";
import { getShortTrxId } from "../../../app/utilities/transaction";

const TransferSummary = ({
  data,
  account,
}: {
  data: Transfer;
  account: string;
}) => {
  const { t } = useTranslation();

  const { from, to, quantity } = data;
  const sender = <Link to={`/account/${from}`}>{from}</Link>;
  const receiver = <Link to={`/account/${to}`}>{to}</Link>;

  return (
    <div className="activity-transfer">
      {from === account && to === account ? (
        <strong>
          {t("account.selfTransfer")} <bdi dir="ltr">{quantity}</bdi>
        </strong>
      ) : from === account ? (
        <>
          <strong className="activity-sent">
            {t("account.sent")} <bdi dir="ltr">{quantity}</bdi>
          </strong>
          <span>
            {" "}
            {t("common.to")} {receiver}
          </span>
        </>
      ) : to === account ? (
        <>
          <strong className="activity-received">
            {t("account.received")} <bdi dir="ltr">{quantity}</bdi>
          </strong>
          <span>
            {" "}
            {t("common.from")} {sender}
          </span>
        </>
      ) : (
        <>
          <strong>
            <bdi dir="ltr">{quantity}</bdi>
          </strong>
          <span>
            {sender}{" "}
            <ArrowRight size={15} role="img" aria-label={t("common.to")} />{" "}
            {receiver}
          </span>
        </>
      )}
    </div>
  );
};

const RawData = ({ data }: { data?: Record<string, unknown> }) =>
  data ? (
    <pre dir="ltr">{JSON.stringify(data, null, 2)}</pre>
  ) : (
    translate("account.dataUnavailable")
  );

type ActivityRowProps = {
  action: HyperionAction;
  accountName: string;
  compact: boolean;
  datesInUtc: boolean;
  status: ReactNode;
};

const ActivityRow = ({
  action,
  accountName,
  compact,
  datesInUtc,
  status,
}: ActivityRowProps) => {
  const { t } = useTranslation();

  const { act, trx_id: id } = action;
  const account = getContractUpdateAccount(act) ?? act?.account;
  const value = action.timestamp || action["@timestamp"];
  const date = formatTimestamp(value, "MMM dd yyyy, HH:mm:ss", datesInUtc);
  const fullDate = date + (datesInUtc ? " UTC" : "");
  const timestamp = !date ? (
    t("common.timeUnavailable")
  ) : compact ? (
    <CompactTimestamp
      value={value}
      fullDate={fullDate}
      datesInUtc={datesInUtc}
    />
  ) : (
    <time>{fullDate}</time>
  );
  const isTransfer = act?.name === "transfer" && Boolean(act.data);
  const transfer = compact && isTransfer && parseTransfer(account, act.data);
  const transaction = id ? (
    <span className="activity-id">
      <Link to={`/transaction/${id}`} title={id}>
        {getShortTrxId(id)}
      </Link>
      {!compact && <CopyTransactionId id={id} />}
      {status}
    </span>
  ) : (
    t("account.idUnavailable")
  );
  const actionType = activityAction(account, act);
  const { rawData, data } = activityData({ act, isTransfer, accountName });
  if (!compact) {
    return (
      <tr>
        <td>{transaction}</td>
        <td>{timestamp}</td>
        <td>{actionType}</td>
        <td>{data}</td>
      </tr>
    );
  }

  return (
    <li>
      <div className="activity-meta">
        <div className="activity-labels">
          {transaction}
          <span className="activity-action">{actionType}</span>
        </div>
        <span className="activity-date">{timestamp}</span>
      </div>
      <div className="activity-data">
        {transfer ? (
          <>
            <TransferSummary data={transfer} account={accountName} />
            <TransferDetails transfer={transfer} inline />
          </>
        ) : isTransfer ? (
          rawData
        ) : (
          data
        )}
      </div>
    </li>
  );
};

export default ActivityRow;

function CopyTransactionId({ id }: { id: string }) {
  const { t } = useTranslation();

  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(
    null,
  );
  return (
    <>
      <button
        type="button"
        aria-label={t("account.copyTransactionId", { id: getShortTrxId(id) })}
        title={t("account.copyIdLabel")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(id);
            setCopyStatus("copied");
          } catch {
            setCopyStatus("failed");
          }
        }}
      >
        <Icon name={copyStatus === "copied" ? "check" : "clipboard"} />
      </button>
      <span role="status">
        {copyStatus === "copied"
          ? t("common.copied")
          : copyStatus === "failed"
            ? t("account.copyUnavailableSelectTheIdBelow")
            : ""}
      </span>
      {copyStatus === "failed" && <code>{id}</code>}
    </>
  );
}

function activityData({
  act,
  isTransfer,
  accountName,
}: {
  act: HyperionAction["act"];
  isTransfer: boolean;
  accountName: string;
}) {
  const rawData = <RawData data={act?.data} />;
  const data =
    !act?.data ||
    !act.account ||
    !act.name ||
    (isTransfer &&
      act.account === "eosio.token" &&
      (!act.data.quantity || !act.data.from || !act.data.to)) ? (
      rawData
    ) : (
      <ErrorBoundary fallback={rawData} resetKeys={[act]}>
        <DisplayActionData
          action={{ account: act.account, name: act.name, data: act.data }}
          account_name={accountName}
        />
      </ErrorBoundary>
    );
  return { rawData, data };
}

function CompactTimestamp({
  value,
  fullDate,
  datesInUtc,
}: {
  value: string;
  fullDate: string;
  datesInUtc: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [mountedAt] = useState(() => new Date());
  const sameYear =
    formatTimestamp(value, "yyyy", datesInUtc) ===
    formatTimestamp(mountedAt, "yyyy", datesInUtc);
  const shortDate = formatTimestamp(
    value,
    sameYear ? "MMM d HH:mm" : "MMM d yyyy HH:mm",
    datesInUtc,
  );
  return (
    <button
      type="button"
      title={fullDate}
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      <time>
        {expanded ? fullDate : shortDate + (datesInUtc ? " UTC" : "")}
      </time>
    </button>
  );
}

function activityAction(account: string, act: HyperionAction["act"]) {
  return (
    <>
      {account && (
        <Link to={`/account/${account}`}>
          <span className="type">{account}</span>
        </Link>
      )}{" "}
      <span className="type">
        {act?.name || translate("account.unknownAction")}
      </span>
    </>
  );
}
