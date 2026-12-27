import { Bytes, Checksum256 } from "@wharfkit/antelope";
import { useState } from "react";
import { Link } from "react-router";

import config from "../../../config";
import { Trans, translate, useTranslation } from "../../../i18n";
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
function accountLink(account: string | number) {
  return <Link to={"/account/" + account}>{account}</Link>;
}
function renderResources(action: DisplayAction) {
  if (
    action.account === "eosio" &&
    action.name === "buyram" &&
    hasScalarFields(action.data, "payer", "receiver", "quant")
  ) {
    return (
      <Trans
        i18nKey="blockchain.buyRam"
        components={{
          payer: accountLink(action.data.payer),
          receiver: accountLink(action.data.receiver),
        }}
        values={{
          amount: tokenFormat(action.data.quant),
          symbol: config.token_symbol,
        }}
      />
    );
  }
  if (
    action.account === "eosio" &&
    action.name === "buyrambytes" &&
    hasScalarFields(action.data, "payer", "receiver", "bytes")
  ) {
    return (
      <Trans
        i18nKey="blockchain.buyBytes"
        components={{
          payer: accountLink(action.data.payer),
          receiver: accountLink(action.data.receiver),
          bytes: <>{String(action.data.bytes)}</>,
        }}
      />
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "claimrewards" &&
    hasScalarFields(action.data, "owner")
  ) {
    return (
      <Trans
        i18nKey="blockchain.claimRewards"
        components={{ owner: accountLink(action.data.owner) }}
      />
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
      <Trans
        i18nKey="blockchain.stake"
        components={{
          account: accountLink(action.data.from),
          receiver: accountLink(action.data.receiver),
        }}
        values={{
          cpu: tokenFormat(action.data.stake_cpu_quantity),
          net: tokenFormat(action.data.stake_net_quantity),
          symbol: config.token_symbol,
        }}
      />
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
      <Trans
        i18nKey="blockchain.unstake"
        components={{
          account: accountLink(action.data.from),
          receiver: accountLink(action.data.receiver),
        }}
        values={{
          cpu: tokenFormat(action.data.unstake_cpu_quantity),
          net: tokenFormat(action.data.unstake_net_quantity),
          symbol: config.token_symbol,
        }}
      />
    );
  }

  if (
    action.account === "eosio" &&
    action.name === "sellram" &&
    hasScalarFields(action.data, "account", "bytes")
  ) {
    return (
      <Trans
        i18nKey="blockchain.sellRam"
        components={{
          account: accountLink(action.data.account),
          bytes: <>{String(action.data.bytes)}</>,
        }}
      />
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
        <Trans
          i18nKey="blockchain.voteProxy"
          components={{
            voter: accountLink(action.data.voter),
            proxy: accountLink(action.data.proxy),
          }}
        />
      );
    } else if (
      Array.isArray(action.data.producers) &&
      action.data.producers.every((p) => typeof p === "string")
    ) {
      return (
        <>
          <Trans
            i18nKey="blockchain.voteProducers"
            components={{ voter: accountLink(action.data.voter) }}
          />
          <br />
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
            <Trans
              i18nKey="blockchain.sent"
              components={{
                from: accountLink(action.data.from),
                to: accountLink(action.data.to),
                quantity: <>{action.data.quantity}</>,
              }}
            />
            {typeof action.data.memo === "string" && action.data.memo ? (
              <span style={{ display: "block" }}>
                {translate("blockchain.memo")} {action.data.memo}
              </span>
            ) : null}
          </>
        );
      }

      return (
        <>
          <Trans
            i18nKey="blockchain.received"
            components={{
              from: accountLink(action.data.from),
              to: accountLink(action.data.to),
              quantity: <>{action.data.quantity}</>,
            }}
          />
          {typeof action.data.memo === "string" && action.data.memo ? (
            <span style={{ display: "block" }}>
              {translate("blockchain.memo")} {action.data.memo}
            </span>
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
        <div>
          {translate("blockchain.updatedAbi", {
            account: contractAccount,
          })}{" "}
        </div>
        <div>SHA256: {sha256(`"${action.data.abi}"`)}</div>
        <br />
        <button
          type="button"
          onClick={() => {
            downloadAbi(action);
          }}
        >
          {translate("blockchain.downloadAbi")}
        </button>
      </>
    );
  }

  if (contractAccount && action.name === "setcode") {
    return (
      <>
        <div>
          {translate("blockchain.updatedCode", {
            account: contractAccount,
          })}{" "}
        </div>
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
          {translate("blockchain.downloadWasm")}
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
        {translate("blockchain.oracle")} {action.data.owner} <br />
        {translate("blockchain.prices")} <br />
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
        <Trans
          i18nKey="blockchain.updateAuth"
          components={{
            account: accountLink(action.data.account),
            permission: (
              <strong style={{ textDecoration: "underline" }}>
                {action.data.permission}
              </strong>
            ),
            parent: (
              <strong style={{ textDecoration: "underline" }}>
                {action.data.parent}
              </strong>
            ),
          }}
        />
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
        <Trans
          i18nKey="blockchain.createAccount"
          components={{
            creator: accountLink(action.data.creator),
            account: accountLink(action.data.name),
          }}
        />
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
        <Trans
          i18nKey="blockchain.approvedTheProposal"
          components={{
            actor: accountLink(action.data.level.actor),
            proposer: accountLink(action.data.proposer),
            proposal: (
              <Link
                to={
                  "/msig/" +
                  action.data.proposer +
                  "/" +
                  action.data.proposal_name
                }
              >
                {action.data.proposal_name}
              </Link>
            ),
          }}
        />
      </>
    );
  }

  if (
    action.account === "eosio.msig" &&
    action.name === "exec" &&
    hasScalarFields(action.data, "executer", "proposer", "proposal_name")
  ) {
    return (
      <Trans
        i18nKey="blockchain.executedProposal"
        components={{
          actor: accountLink(action.data.executer),
          proposer: accountLink(action.data.proposer),
          proposal: (
            <Link
              to={
                "/msig/" +
                action.data.proposer +
                "/" +
                action.data.proposal_name
              }
            >
              {action.data.proposal_name}
            </Link>
          ),
        }}
      />
    );
  }
  if (
    action.account === "eosio.msig" &&
    action.name === "cancel" &&
    hasScalarFields(action.data, "canceler", "proposer", "proposal_name")
  ) {
    return (
      <Trans
        i18nKey="blockchain.cancelledProposal"
        components={{
          actor: accountLink(action.data.canceler),
          proposer: accountLink(action.data.proposer),
          proposal: (
            <Link
              to={
                "/msig/" +
                action.data.proposer +
                "/" +
                action.data.proposal_name
              }
            >
              {action.data.proposal_name}
            </Link>
          ),
        }}
      />
    );
  }
}
function ActionFields({ action }: { action: DisplayAction }) {
  const { t } = useTranslation();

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
        <Trans
          i18nKey="blockchain.proposal"
          components={{
            proposer: accountLink(action.data.proposer),
            proposal: (
              <Link
                to={
                  "/msig/" +
                  action.data.proposer +
                  "/" +
                  action.data.proposal_name
                }
              >
                {action.data.proposal_name}
              </Link>
            ),
          }}
          values={{
            actions: action.data.trx.actions.length,
            approvals: action.data.requested.length,
          }}
        />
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
                ? t("blockchain.hideTransaction")
                : t("blockchain.viewTransaction")}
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
                        ? t("blockchain.collapseToHideLargeData")
                        : t("blockchain.expandToShowLargeData")}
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
