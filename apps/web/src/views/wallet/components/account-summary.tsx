import { use } from "react";
import { Link } from "react-router";

import AccountTotals from "../../../app/components/account-totals";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import { calculateBreakDown } from "../../../app/utilities/account";
import { formatTimestamp } from "../../../app/utilities/date";

const AccountSummary = ({ overview = false }: { overview?: boolean }) => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { account, delband, userres } = wallet.walletAccount;

  const heading = overview && (
    <h1 className="page-heading">{t("wallet.myWallet")}</h1>
  );
  if (!account) return heading;

  const breakdown = calculateBreakDown({ account, delband, userres });

  return (
    <div className="account-overview acc_sec_wide">
      <div className="cont_sec acc_sec">
        <div className="account-heading">
          {heading}
          <Link to={`/account/${account.account_name}`}>
            {account.account_name}
          </Link>
        </div>
        <p>
          {t("wallet.created")}{" "}
          {formatTimestamp(account.created, "MMM dd yyyy, HH:mm:ss")}
        </p>
        <AccountTotals account={account} breakdown={breakdown} showStake />
      </div>
    </div>
  );
};

export default AccountSummary;
