import { use } from "react";

import ResourceUtilization from "../../../app/components/resource-utilization";
import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import { calculateBreakDown } from "../../../app/utilities/account";
import { formatUsdBalance } from "../../../app/utilities/account-prices";
import { formatTimestamp } from "../../../app/utilities/date";
import { tokenFormat } from "../../../app/utilities/format";

const AccountSummary = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { tokenPrice } = wallet;
  const { account, delband, userres } = wallet.walletAccount;

  if (!account) return;

  const breakdown = calculateBreakDown({ account, delband, userres });
  const totalStaked =
    breakdown.cpuStakedSelf +
    breakdown.cpuStakedToOthers +
    breakdown.netStakedSelf +
    breakdown.netStakedToOthers;
  const resourceDetail = `CPU ${tokenFormat(
    breakdown.cpuStakedSelf + breakdown.cpuStakedToOthers,
    0,
  )} / NET ${tokenFormat(
    breakdown.netStakedSelf + breakdown.netStakedToOthers,
    0,
  )}`;

  return (
    <>
      <div className="wallet_sec">
        <div className="cont_sec acc_sec">
          <div className="util_box">
            <div className="util_block">
              <div className="left_desc">
                <div className="heading_sec">
                  <h2>{t("wallet.myWallet")}</h2>
                  <div className="block_id">
                    <h3>
                      {account.account_name}
                      <span>
                        {t("wallet.created")}{" "}
                        {formatTimestamp(
                          account.created,
                          "MMM dd yyyy, HH:mm:ss",
                        )}
                      </span>
                    </h3>
                  </div>
                </div>
                <div className="performance_box">
                  <ul className="performance">
                    <li className="metric_primary">
                      <span>{t("common.totalBalance")}</span>
                      {tokenFormat(breakdown.totalBalance, 3)}{" "}
                      {config.token_symbol}
                      <small>
                        {formatUsdBalance(breakdown.totalBalance, tokenPrice)}
                      </small>
                    </li>
                    <li className="metric_primary">
                      <span>{t("common.available")}</span>
                      {tokenFormat(breakdown.liquidBalance, 3)}{" "}
                      {config.token_symbol}
                      <small>
                        {formatUsdBalance(breakdown.liquidBalance, tokenPrice)}
                      </small>
                    </li>
                    <li>
                      <span>{t("wallet.stakedResources")}</span>
                      {tokenFormat(totalStaked, 0)} {config.token_symbol}
                      <small>{resourceDetail}</small>
                    </li>
                    <li>
                      <span>{t("wallet.refunding")}</span>
                      {tokenFormat(breakdown.unstaking, 3)}{" "}
                      {config.token_symbol}
                      <small>
                        {tokenFormat(breakdown.stakedByOthers, 0)}{" "}
                        {t("wallet.stakedByOthers")}
                      </small>
                    </li>
                  </ul>
                </div>
              </div>
              <ResourceUtilization account={account} showStake />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default AccountSummary;
