import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ErrorBoundary } from "react-error-boundary";
import DisplayActionData from "../../../app/components/blockchain/action/display-action-data";
import Icon from "../../../app/components/ui/Icon";
import { getContractUpdateAccount } from "../../../app/services/historyAdapters";
import type { HyperionAction } from "../../../app/types/blockchain";
import { formatTimestamp } from "../../../app/utilities/date";
import { getShortTrxId } from "../../../app/utilities/transaction";

const TransferSummary = ({
  data,
  account,
}: {
  data: Record<string, unknown>;
  account: string;
}) => {
  const from = typeof data.from === "string" ? data.from : null;
  const to = typeof data.to === "string" ? data.to : null;
  const amount =
    typeof data.amount === "string" || typeof data.amount === "number"
      ? data.amount
      : "";
  const symbol = typeof data.symbol === "string" ? data.symbol : "";
  const quantity =
    typeof data.quantity === "string" && data.quantity
      ? data.quantity
      : amount !== ""
        ? [amount, symbol].join(" ").trim()
        : "";
  const sender = from && <Link to={`/account/${from}`}>{from}</Link>;
  const receiver = to && <Link to={`/account/${to}`}>{to}</Link>;

  return (
    <div className="activity-transfer">
      {from === account && to === account ? (
        <strong>Self transfer {quantity}</strong>
      ) : from === account ? (
        <>
          <strong className="activity-sent">Sent {quantity}</strong>
          {receiver && <span> to {receiver}</span>}
        </>
      ) : to === account ? (
        <>
          <strong className="activity-received">Received {quantity}</strong>
          {sender && <span> from {sender}</span>}
        </>
      ) : (
        <>
          <strong>{quantity || "Transfer"}</strong>
          {sender && receiver ? (
            <span>
              {sender} <ArrowRight size={15} role="img" aria-label="to" />{" "}
              {receiver}
            </span>
          ) : (
            <span>
              {sender && <>from {sender}</>}
              {receiver && <>to {receiver}</>}
            </span>
          )}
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
  const transfer = act?.name === "transfer" && act.data;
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
  const rawData = <RawData data={act?.data} />;
  const data =
    !act?.data ||
    !act.account ||
    !act.name ||
    (transfer &&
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
        <div className="activity-data">
          {transfer && account === "eosio.token" && <div>{actionType}</div>}
          {id && <code>{id}</code>}
          {transfer ? rawData : data}
        </div>
      )}
    </li>
  );
};

export default ActivityRow;
