import { Outlet } from "react-router";

import { useTranslation } from "../../../app/i18n";
import WalletTabs from "../components/wallet-tabs";

const Utilities = () => {
  const { t } = useTranslation();

  return (
    <div className="form_box manage_form active">
      <WalletTabs
        label={t("utilities.walletUtilities")}
        base="/wallet/utilities"
        tabs={[
          ["keys", t("utilities.keyGenerator")],
          ["format-keys", t("utilities.formatKeys")],
          ["cancel-deferred", t("utilities.cancelDeferred")],
          ["upload-contract", t("utilities.uploadContract")],
        ]}
      />

      <Outlet />
    </div>
  );
};

export default Utilities;
