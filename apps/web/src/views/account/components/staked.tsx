import { Link, useLocation } from "react-router";

import config from "../../../app/config";
import { tokenFormat } from "../../../app/utilities/format";

const Staked = ({ account, accInfo }) => {
  const { hash, search } = useLocation();
  const activeTab = hash === "#staked-to" ? "staked-to" : "staked-from";

  if (!account) return;

  return (
    <>
      <ul className="tabbbing">
        <li className={`${activeTab === "staked-from" ? "active" : ""}`}>
          <Link to={{ search, hash: "#staked-from" }}>
            Staked from {account.account_name} (
            {(accInfo && accInfo.delegated_to.length) || 0})
          </Link>
        </li>
        <li className={`${activeTab === "staked-to" ? "active" : ""}`}>
          <Link to={{ search, hash: "#staked-to" }}>
            Staked to {account.account_name} (
            {(accInfo && accInfo.delegated_from.length) || 0})
          </Link>
        </li>
      </ul>
      <DelegationsSent activeTab={activeTab} accInfo={accInfo} />
      <DelegationsReceived activeTab={activeTab} accInfo={accInfo} />
    </>
  );
};

export default Staked;

function DelegationsReceived({ activeTab, accInfo }) {
  return (
    <div
      className={`tab staked-to ${activeTab === "staked-to" ? "active" : null}`}
      // id="staked-to"
    >
      <table>
        <tbody>
          <tr>
            <th>To</th>
            <th>CPU Staked</th>
            <th>NET Staked</th>
            <th>Total Staked</th>
          </tr>
          {!accInfo || (accInfo && accInfo.delegated_from.length === 0) ? (
            <tr>
              <td colSpan={4}>No stakes found</td>
            </tr>
          ) : null}
          {accInfo &&
            accInfo.delegated_from.map((delegatedFrom) => (
              <tr key={delegatedFrom.del_from}>
                <td>
                  <Link to={`/account/${delegatedFrom.del_from}`}>
                    {delegatedFrom.del_from}
                  </Link>
                </td>
                <td>
                  {tokenFormat(
                    delegatedFrom.cpu_weight /
                      Math.pow(10, config.token_precision),
                  )}{" "}
                  {config.token_symbol}
                </td>
                <td>
                  {tokenFormat(
                    delegatedFrom.net_weight /
                      Math.pow(10, config.token_precision),
                  )}{" "}
                  {config.token_symbol}
                </td>
                <td>
                  {tokenFormat(
                    Number(
                      parseFloat(delegatedFrom.cpu_weight) +
                        parseFloat(delegatedFrom.net_weight),
                    ) / Math.pow(10, config.token_precision),
                  )}{" "}
                  {config.token_symbol}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function DelegationsSent({ activeTab, accInfo }) {
  return (
    <div
      className={`tab staked-from no_scroll ${
        activeTab === "staked-from" ? "active" : null
      }`}
      //id="staked-from"
    >
      <div className="table_row">
        <div className="table_row_inner">
          <table>
            <tbody>
              <tr>
                <th>To</th>
                <th>CPU Staked</th>
                <th>NET Staked</th>
                <th>Total Staked</th>
              </tr>
              {!accInfo || (accInfo && accInfo.delegated_to.length === 0) ? (
                <tr>
                  <td colSpan={4}>No stakes found</td>
                </tr>
              ) : null}
              {accInfo &&
                accInfo.delegated_to.map((delegatedTo) => (
                  <tr key={delegatedTo.account_name}>
                    <td>
                      <Link to={`/account/${delegatedTo.account_name}`}>
                        {delegatedTo.account_name}
                      </Link>
                    </td>
                    <td>
                      {tokenFormat(
                        delegatedTo.cpu_weight /
                          Math.pow(10, config.token_precision),
                      )}{" "}
                      WAX
                    </td>
                    <td>
                      {tokenFormat(
                        delegatedTo.net_weight /
                          Math.pow(10, config.token_precision),
                      )}{" "}
                      WAX
                    </td>
                    <td>
                      {tokenFormat(
                        Number(
                          parseFloat(delegatedTo.cpu_weight) +
                            parseFloat(delegatedTo.net_weight),
                        ) / Math.pow(10, config.token_precision),
                      )}{" "}
                      WAX
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      {accInfo && accInfo.delegated_to.length > 0 ? (
        <div className="btn_container">
          <Link to={`/wallet/resources/unstake`} className="more_btn">
            Unstake
          </Link>
        </div>
      ) : null}
    </div>
  );
}
