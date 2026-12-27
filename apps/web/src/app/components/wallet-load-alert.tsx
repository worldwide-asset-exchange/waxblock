import { use } from "react";

import { WalletContext } from "../contexts/wallet-context";
import { useTranslation } from "../i18n";

const WalletLoadAlert = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  if (!wallet?.walletLoadFailed) return null;

  return (
    <div className="cont_sec">
      <p role="alert">{t("wallet.walletToolsCouldNotLoad")}</p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => window.location.reload()}
      >
        {t("common.reloadPage")}
      </button>
    </div>
  );
};

export default WalletLoadAlert;
