import { ArrowRight, ChevronDown } from "lucide-react";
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
  const { from, to, quantity } = data;
  const sender = <Link to={`/account/${from}`}>{from}</Link>;
  const receiver = <Link to={`/account/${to}`}>{to}</Link>;

  return (
    <div className="activity-transfer">
      {from === account && to === account ? (
        <strong>Self transfer {quantity}</strong>
      ) : from === account ? (
        <>
          <strong className="activity-sent">Sent {quantity}</strong>
          <span> to {receiver}</span>
        </>
      ) : to === account ? (
        <>
          <strong className="activity-received">Received {quantity}</strong>
          <span> from {sender}</span>
        </>
      ) : (
        <>
          <strong>{quantity}</strong>
          <span>
            {sender} <ArrowRight size={15} role="img" aria-label="to" />{" "}
            {receiver}
          </span>
        </>
      )}
    </div>
  );
};

const RawData = ({ data }: { data?: Record<string, unknown> }) =>
  data ? <pre>{JSON.stringify(data, null, 2)}</pre> : "Data unavailable";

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
  const [expanded, setExpanded] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(
    null,
  );
  const { act, trx_id: id } = action;
  const account = getContractUpdateAccount(act) ?? act?.account;
  const date = formatTimestamp(
    action.timestamp || action["@timestamp"],
    "MMM dd yyyy, HH:mm:ss",
    datesInUtc,
  );
  const isTransfer = act?.name === "transfer" && Boolean(act.data);
  const transfer = compact && isTransfer && parseTransfer(account, act.data);
  const transaction = transactionLink({
    id,
    setCopyStatus,
    copyStatus,
    status,
  });
  const { actionType, timestamp } = activityMetadata({
    account,
    act,
    date,
    datesInUtc,
  });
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
      <div className="activity-summary">
        <div>
          {transfer && (
            <TransferSummary data={transfer} account={accountName} />
          )}
          {(!transfer || account !== "eosio.token") && (
            <span>{actionType}</span>
          )}
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? "Hide data" : "View data"}
          onClick={() => setExpanded((open) => !open)}
        >
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="activity-meta">
        {transaction}
        {timestamp}
      </div>
      {expanded && (
        <ExpandedActivity
          transfer={transfer}
          account={account}
          actionType={actionType}
          id={id}
          isTransfer={isTransfer}
          rawData={rawData}
          data={data}
        />
      )}
    </li>
  );
};

export default ActivityRow;

function transactionLink({
  id,
  setCopyStatus,
  copyStatus,
  status,
}: {
  id: string;
  copyStatus: "copied" | "failed" | null;
  setCopyStatus: (status: "copied" | "failed") => void;
  status: ReactNode;
}) {
  const transaction = id ? (
    <span className="activity-id">
      <Link to={`/transaction/${id}`} title={id}>
        {getShortTrxId(id)}
      </Link>
      <button
        type="button"
        aria-label={`Copy transaction ID ${getShortTrxId(id)}`}
        title="Copy transaction ID"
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
      {status}
      <span role="status">
        {copyStatus === "copied"
          ? "Copied"
          : copyStatus === "failed"
            ? "Copy unavailable. Select the ID below."
            : ""}
      </span>
      {copyStatus === "failed" && <code>{id}</code>}
    </span>
  ) : (
    "ID unavailable"
  );
  return transaction;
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

function activityMetadata({
  account,
  act,
  date,
  datesInUtc,
}: {
  account: string;
  act: HyperionAction["act"];
  date: string;
  datesInUtc: boolean;
}) {
  const actionType = (
    <>
      {account && (
        <Link to={`/account/${account}`}>
          <span className="type">{account}</span>
        </Link>
      )}{" "}
      <span className="type">{act?.name || "Unknown action"}</span>
    </>
  );
  const timestamp = date ? (
    <time>
      {date}
      {datesInUtc && " UTC"}
    </time>
  ) : (
    "Time unavailable"
  );
  return { actionType, timestamp };
}

function ExpandedActivity({
  transfer,
  account,
  actionType,
  id,
  isTransfer,
  rawData,
  data,
}: {
  transfer: Transfer | false | null;
  account: string;
  actionType: ReactNode;
  id: string;
  isTransfer: boolean;
  rawData: ReactNode;
  data: ReactNode;
}) {
  return (
    <div className="activity-data">
      {transfer && account === "eosio.token" && <div>{actionType}</div>}
      {id && <code>{id}</code>}
      {transfer ? (
        <TransferDetails transfer={transfer} />
      ) : isTransfer ? (
        rawData
      ) : (
        data
      )}
    </div>
  );
}
