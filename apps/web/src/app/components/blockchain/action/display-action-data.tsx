import { Bytes, Checksum256 } from "@wharfkit/antelope";
import { useState } from "react";
import { Link } from "react-router";

import config from "../../../config";
import { getContractUpdateAccount } from "../../../services/historyAdapters";
import { tokenFormat } from "../../../utilities/format";
import { hexToString } from "../../../utilities/utility";
import JsonViewer from "../../ui/JsonViewer";

type ActionData = Record<string, unknown>;

function hasScalarFields<K extends string>(
  data: unknown,
  ...keys: K[]
): data is ActionData & Record<K, string | number> {
  return (
    typeof data === "object" &&
    data !== null &&
    keys.every((key) => {
      const value: unknown = Reflect.get(data, key);
      return typeof value === "string" || typeof value === "number";
    })
  );
}

const sha256 = (input: string | number[]) =>
  Checksum256.hash(Bytes.from(input, "utf8")).toString();

type DisplayAction = {
  account: string;
  name: string;
  data?: ActionData;
};

const DisplayActionData = ({
  action,
  account_name,
}: {
  action: DisplayAction;
  account_name?: string;
}) => {
  return (
    renderResources(action) ??
    renderVotesAndTransfers(action, account_name) ??
    renderContractUpdate(action) ??
    renderAccountAction(action) ??
    renderMultisig(action) ?? <ActionFields action={action} />
  );
};
function renderResources(action: DisplayAction) {
  if (
    action.account === "eosio" &&
    action.name === "buyram" &&
    hasScalarFields(action.data, "payer", "receiver", "quant")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.payer}`}>{action.data.payer}</Link>{" "}
        bought {tokenFormat(action.data.quant)} {config.token_symbol} of RAM for{" "}
        <Link to={`/account/${action.data.receiver}`}>
          {action.data.receiver}
        </Link>
      </>
    );
  }
  if (
    action.account === "eosio" &&
    action.name === "buyrambytes" &&
    hasScalarFields(action.data, "payer", "receiver", "bytes")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.payer}`}>{action.data.payer}</Link>{" "}
        bought {action.data.bytes} bytes of RAM for{" "}
        <Link to={`/account/${action.data.receiver}`}>
          {action.data.receiver}
        </Link>
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "claimrewards" &&
    hasScalarFields(action.data, "owner")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.owner}`}>{action.data.owner}</Link>{" "}
        claimed validator rewards
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "delegatebw" &&
    hasScalarFields(
      action.data,
      "from",
      "receiver",
      "stake_cpu_quantity",
      "stake_net_quantity",
    )
  ) {
    return (
      <>
        <Link to={`/account/${action.data.from}`}>{action.data.from}</Link>{" "}
        staked {tokenFormat(action.data.stake_cpu_quantity)}{" "}
        {config.token_symbol} of CPU and{" "}
        {tokenFormat(action.data.stake_net_quantity)} {config.token_symbol} of
        NET from{" "}
        <Link to={`/account/${action.data.receiver}`}>
          {action.data.receiver}
        </Link>
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "undelegatebw" &&
    hasScalarFields(
      action.data,
      "from",
      "receiver",
      "unstake_cpu_quantity",
      "unstake_net_quantity",
    )
  ) {
    return (
      <>
        <Link to={`/account/${action.data.from}`}>{action.data.from}</Link>{" "}
        unstaked {tokenFormat(action.data.unstake_cpu_quantity)}{" "}
        {config.token_symbol} of CPU and{" "}
        {tokenFormat(action.data.unstake_net_quantity)} {config.token_symbol} of
        NET from{" "}
        <Link to={`/account/${action.data.receiver}`}>
          {action.data.receiver}
        </Link>
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "sellram" &&
    hasScalarFields(action.data, "account", "bytes")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.account}`}>
          {action.data.account}
        </Link>{" "}
        sold {action.data.bytes} bytes of RAM{" "}
      </>
    );
  }
}
function renderVotesAndTransfers(action: DisplayAction, account_name?: string) {
  if (
    action.account === "eosio" &&
    action.name === "voteproducer" &&
    hasScalarFields(action.data, "voter", "proxy")
  ) {
    if (action.data.proxy !== "") {
      return (
        <>
          <Link to={`/account/${action.data.voter}`}>{action.data.voter}</Link>{" "}
          voted for proxy{" "}
          <Link to={`/account/${action.data.proxy}`}>{action.data.proxy}</Link>
        </>
      );
    } else if (
      Array.isArray(action.data.producers) &&
      action.data.producers.every((p) => typeof p === "string")
    ) {
      return (
        <>
          <Link to={`/account/${action.data.voter}`}>{action.data.voter}</Link>{" "}
          voted for producers <br />
          {action.data.producers.map((producer) => (
            <span
              style={{ display: "inline-block", width: "150px" }}
              key={producer}
            >
              <Link to={`/account/${producer}`}>{producer}</Link>
            </span>
          ))}
        </>
      );
    }
  }

  if (
    action.account === "eosio.token" &&
    action.name === "transfer" &&
    hasScalarFields(action.data, "from", "to", "quantity")
  ) {
    if (account_name) {
      if (action.data.from === account_name) {
        return (
          <>
            <Link to={`/account/${action.data.from}`}>{action.data.from}</Link>{" "}
            sent {action.data.quantity} to{" "}
            <Link to={`/account/${action.data.to}`}>{action.data.to}</Link>
            {typeof action.data.memo === "string" && action.data.memo ? (
              <span style={{ display: "block" }}>Memo: {action.data.memo}</span>
            ) : null}
          </>
        );
      }

      return (
        <>
          <Link to={`/account/${action.data.to}`}>{action.data.to}</Link>{" "}
          received {action.data.quantity} from{" "}
          <Link to={`/account/${action.data.from}`}>{action.data.from}</Link>
          {typeof action.data.memo === "string" && action.data.memo ? (
            <span style={{ display: "block" }}>Memo: {action.data.memo}</span>
          ) : null}
        </>
      );
    }
  }
}
function renderContractUpdate(action: DisplayAction) {
  const contractAccount = getContractUpdateAccount(action);

  const downloadAbi = async (action: DisplayAction) => {
    const abi = `"${action.data.abi}"`;

    const blob = new Blob([abi], { type: "octet/stream" });
    const url = window.URL.createObjectURL(blob);
    //window.location.assign(url);

    const a = document.createElement("a");
    document.body.appendChild(a);
    a.style = "display: none";
    a.href = url;
    a.download = contractAccount + ".abi";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const downloadWasm = async (action: DisplayAction) => {
    const wasm = `${action.data.code}`;

    const blob = new Blob([wasm], { type: "octet/stream" });
    const url = window.URL.createObjectURL(blob);
    //window.location.assign(url);

    const a = document.createElement("a");
    document.body.appendChild(a);
    a.style = "display: none";
    a.href = url;
    a.download = contractAccount + ".wasm";
    a.click();
    window.URL.revokeObjectURL(url);
  };
  if (contractAccount && action.name === "setabi") {
    return (
      <>
        <div>The ABI for {contractAccount} was updated. </div>
        <div>SHA256: {sha256(`"${action.data.abi}"`)}</div>
        <br />
        <button
          type="button"
          onClick={() => {
            downloadAbi(action);
          }}
        >
          Download ABI
        </button>
      </>
    );
  }

  if (contractAccount && action.name === "setcode") {
    return (
      <>
        <div>The Code for {contractAccount} was updated. </div>
        <div>
          SHA256: {action.data ? sha256(hexToString(action.data.code)) : null}
        </div>
        <br />
        <button
          type="button"
          onClick={() => {
            downloadWasm(action);
          }}
        >
          Download WASM
        </button>
      </>
    );
  }
}
function renderAccountAction(action: DisplayAction) {
  if (
    action.account === "delphioracle" &&
    action.name === "write" &&
    hasScalarFields(action.data, "owner") &&
    Array.isArray(action.data.quotes) &&
    action.data.quotes.every(
      (q) => hasScalarFields(q, "pair", "value") && typeof q.pair === "string",
    )
  ) {
    return (
      <>
        Oracle: {action.data.owner} <br />
        Prices: <br />
        {action.data.quotes.map((quote) => (
          <span
            style={{ display: "inline-block", width: "150px" }}
            key={quote.pair}
          >
            {quote.value} {quote.pair.toUpperCase()}
          </span>
        ))}
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "updateauth" &&
    hasScalarFields(action.data, "account", "permission", "parent")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.account}`}>
          {action.data.account}
        </Link>{" "}
        set the permission{" "}
        <strong style={{ textDecoration: "underline" }}>
          {action.data.permission}
        </strong>{" "}
        with the parent permission{" "}
        <strong style={{ textDecoration: "underline" }}>
          {action.data.parent}
        </strong>{" "}
        to have the authentication
        <JsonViewer value={action.data.auth} />
      </>
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "newaccount" &&
    hasScalarFields(action.data, "creator", "name")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.creator}`}>
          {action.data.creator}
        </Link>{" "}
        created the account{" "}
        <Link to={`/account/${action.data.name}`}>{action.data.name}</Link> with
        permissions set the permission
        <br />
        <br />
        <div style={{ paddingBottom: "15px" }}>
          <strong style={{ textDecoration: "underline" }}>@owner</strong>
          <JsonViewer value={action.data.owner} />
        </div>
        <div style={{ paddingBottom: "15px" }}>
          <strong style={{ textDecoration: "underline" }}>@active</strong>
          <JsonViewer value={action.data.active} />
        </div>
      </>
    );
  }
}
function renderMultisig(action: DisplayAction) {
  if (
    action.account === "eosio.msig" &&
    action.name === "approve" &&
    hasScalarFields(action.data, "proposer", "proposal_name") &&
    hasScalarFields(action.data.level, "actor")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.level.actor}`}>
          {action.data.level.actor}
        </Link>{" "}
        approved the proposal{" "}
        <Link to={`/msig/${action.data.proposer}/${action.data.proposal_name}`}>
          {action.data.proposal_name}
        </Link>{" "}
        from{" "}
        <Link to={`/account/${action.data.proposer}`}>
          {action.data.proposer}
        </Link>
      </>
    );
  }

  if (
    action.account === "eosio.msig" &&
    action.name === "exec" &&
    hasScalarFields(action.data, "executer", "proposer", "proposal_name")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.executer}`}>
          {action.data.executer}
        </Link>{" "}
        executed proposal{" "}
        <Link to={`/msig/${action.data.proposer}/${action.data.proposal_name}`}>
          {action.data.proposal_name}
        </Link>{" "}
        from{" "}
        <Link to={`/account/${action.data.proposer}`}>
          {action.data.proposer}
        </Link>
      </>
    );
  }
  if (
    action.account === "eosio.msig" &&
    action.name === "cancel" &&
    hasScalarFields(action.data, "canceler", "proposer", "proposal_name")
  ) {
    return (
      <>
        <Link to={`/account/${action.data.canceler}`}>
          {action.data.canceler}
        </Link>{" "}
        cancelled proposal{" "}
        <Link to={`/msig/${action.data.proposer}/${action.data.proposal_name}`}>
          {action.data.proposal_name}
        </Link>{" "}
        from{" "}
        <Link to={`/account/${action.data.proposer}`}>
          {action.data.proposer}
        </Link>
      </>
    );
  }
}
function ActionFields({ action }: { action: DisplayAction }) {
  const [toggleLargeData, setToggleLargeData] = useState<
    Record<string, boolean>
  >({});
  if (
    action.account === "eosio.msig" &&
    action.name === "propose" &&
    hasScalarFields(action.data, "proposer", "proposal_name") &&
    action.data.trx &&
    typeof action.data.trx === "object" &&
    "actions" in action.data.trx &&
    Array.isArray(action.data.trx.actions) &&
    Array.isArray(action.data.requested)
  ) {
    const dataKey = `${action.data.proposer}-${action.data.proposal_name}`;
    return (
      <>
        <Link to={`/account/${action.data.proposer}`}>
          {action.data.proposer}
        </Link>{" "}
        proposed multi-sig{" "}
        <Link to={`/msig/${action.data.proposer}/${action.data.proposal_name}`}>
          {action.data.proposal_name}
        </Link>{" "}
        with {action.data.trx.actions.length} actions and{" "}
        {action.data.requested.length} requested approvals
        <br />
        <div
          style={{
            display:
              typeof toggleLargeData[dataKey] === "boolean" &&
              !toggleLargeData[dataKey]
                ? "none"
                : "block",
          }}
        >
          <JsonViewer value={action.data.trx} />
        </div>
        {typeof toggleLargeData[dataKey] === "undefined"
          ? setToggleLargeData({
              ...toggleLargeData,
              [dataKey]: false,
            })
          : null}
        {typeof toggleLargeData[dataKey] === "boolean" ? (
          <span style={{ paddingLeft: 0 }}>
            <button
              type="button"
              style={{ cursor: "pointer", color: "#7D70F6" }}
              onClick={() => {
                setToggleLargeData({
                  ...toggleLargeData,
                  [dataKey]: toggleLargeData[dataKey] ? false : true,
                });
              }}
            >
              (
              {toggleLargeData[dataKey]
                ? "Hide Transaction"
                : "View Transaction"}
              )
            </button>
          </span>
        ) : null}
      </>
    );
  }
  const renderItem = (key: string, item: unknown, level: number) => {
    if (item == null) return null;
    if (typeof item !== "object") return <span>{String(item)}</span>;
    if (
      ["immutable_template_data", "immutable_data", "mutable_data"].includes(
        key,
      )
    ) {
      const name =
        "first" in item ? item.first : "key" in item ? item.key : undefined;
      const pair =
        "second" in item
          ? item.second
          : "value" in item
            ? item.value
            : undefined;
      if (typeof name === "string" && Array.isArray(pair) && pair.length > 1)
        return (
          <span>
            {name}: {String(pair[1])}
          </span>
        );
    }
    return renderData(item, level + 1);
  };
  const renderData = (data: object | undefined, level: number = 0) => {
    if (!data) return;
    return (
      <>
        {Object.entries(data).map(([dataKey, value]: [string, unknown]) => (
          <div
            key={dataKey}
            style={{
              paddingLeft: `${level > 0 ? 20 : 0}px`,
              maxWidth: "991px",
              textOverflow: "ellipsis",
            }}
            data-level={level}
          >
            <span className="fw-bold">{dataKey}: </span>

            {typeof value === "boolean" ? (
              <span
                style={{
                  maxWidth: "767px",
                  textOverflow: "ellipsis",
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  display: "block",
                }}
              >
                {value.toString()}
              </span>
            ) : null}

            {typeof value === "object" && Array.isArray(value) ? (
              <>
                {value.length > 15 ? (
                  <span style={{ paddingLeft: 0 }}>
                    <button
                      type="button"
                      style={{ cursor: "pointer", color: "#7D70F6" }}
                      onClick={() => {
                        setToggleLargeData({
                          ...toggleLargeData,
                          [dataKey]: toggleLargeData[dataKey] ? false : true,
                        });
                      }}
                    >
                      (
                      {toggleLargeData[dataKey]
                        ? "Collapse to hide large data"
                        : "Expand to show large data"}
                      )
                    </button>
                  </span>
                ) : null}
                <div
                  style={{
                    paddingLeft: "20px",
                    paddingBottom: "10px",
                    display:
                      (value.length > 15 && !toggleLargeData[dataKey]) ||
                      value.length === 0
                        ? "none"
                        : "block",
                  }}
                >
                  {Array.from(value.entries()).map(
                    ([valueIndex, dataValue]) => (
                      <div key={valueIndex} style={{ paddingBottom: "10px" }}>
                        {renderItem(dataKey, dataValue, level)}
                      </div>
                    ),
                  )}
                </div>
              </>
            ) : null}

            {typeof value === "object" && !Array.isArray(value) ? (
              <>{renderData(value, level + 1)}</>
            ) : null}

            {typeof value === "string" || typeof value === "number" ? (
              <>
                {(() => {
                  switch (dataKey) {
                    case "from":
                    case "to":
                    case "owner":
                    case "claimer":
                    case "miner":
                    case "authorized_minter":
                    case "collection_name":
                    case "new_asset_owner":
                    case "contract":
                    case "asset_owner":
                      return (
                        <span>
                          <Link to={`/account/${value}`}>{value}</Link>
                        </span>
                      );
                    default:
                      return <span>{value}</span>;
                  }
                })()}
              </>
            ) : null}
          </div>
        ))}
      </>
    );
  };

  return <>{renderData(action.data)}</>;
}
export default DisplayActionData;
