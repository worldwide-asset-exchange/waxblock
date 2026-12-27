import { Outlet } from "react-router";

import { useTranslation } from "../../../app/i18n";
import WalletTabs from "../components/wallet-tabs";

const Resources = () => {
  const { t } = useTranslation();

  return (
    <div className="form_box manage_form active">
      <h2>{t("resources.manageCpuNet")}</h2>

      <WalletTabs
        label={t("resources.walletResources")}
        base="/wallet/resources"
        tabs={[
          ["stake", t("resources.stake")],
          ["unstake", t("resources.unstake")],
          ["refund", t("resources.refund")],
        ]}
      />

      <Outlet />
    </div>
  );
};

export default Resources;
