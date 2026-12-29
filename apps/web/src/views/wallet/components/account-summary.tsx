import { type ReactNode, use } from "react";

import AccountTotals from "../../../app/components/account-totals";
import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import { calculateBreakDown } from "../../../app/utilities/account";
import { formatTimestamp } from "../../../app/utilities/date";

const AccountSummary = ({
  overview = false,
  children,
}: {
  overview?: boolean;
  children?: ReactNode;
}) => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { account, delband, userres } = wallet.walletAccount;

  const Heading = overview ? "h1" : "div";
  if (!account) return null;

  const breakdown = calculateBreakDown({ account, delband, userres });

  return (
    <div className="account-overview acc_sec_wide">
      <div className="cont_sec acc_sec">
        <div className="account-heading">
          <Heading className="wallet-title page-heading">
            <span>{t("wallet.myWallet")}</span>
            <span>{account.account_name}</span>
          </Heading>
          {children}
        </div>
        <p>
          WAX {config.network_type} · {t("wallet.created")}{" "}
          {formatTimestamp(account.created, "MMM dd yyyy, HH:mm:ss")}
        </p>
        <AccountTotals account={account} breakdown={breakdown} showStake />
      </div>
    </div>
  );
};

export default AccountSummary;
