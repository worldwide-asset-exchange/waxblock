import { Helmet } from "react-helmet-async";
import { Outlet } from "react-router";

import { useTranslation } from "../../app/i18n";

const Settings = () => {
  const { t } = useTranslation();
  return (
    <div className="mid_sec">
      <Helmet>
        <title>{t("common.settings")}</title>
      </Helmet>
      <div className="form_sec full">
        <Outlet />
      </div>
    </div>
  );
};

export default Settings;
