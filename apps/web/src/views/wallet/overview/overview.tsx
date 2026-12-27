import { use } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import Tokens from "../../account/components/tokens";

const WalletOverview = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { walletAccount } = wallet;

  return (
    <>
      <Helmet>
        <title>{t("wallet.walletWaxExplorer")}</title>
      </Helmet>
      <div className="form_box wallet-overview active">
        <h2>{t("common.wallet")}</h2>
        <Tokens balances={walletAccount.balances} showTransferAction />
      </div>
    </>
  );
};

export default WalletOverview;
