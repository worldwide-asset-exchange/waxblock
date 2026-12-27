import { Link, Outlet, useLocation } from "react-router";

import config from "../../../app/config";
import { useTranslation } from "../../../app/i18n";

const Vote = () => {
  const { t } = useTranslation();

  const location = useLocation();

  return (
    <>
      <div className="form_box vote_form active">
        <h2>{t("common.vote")}</h2>
        <ul className="form_tabs">
          <li
            className={`${
              ["/wallet/vote", "/wallet/vote/producers"].includes(
                location.pathname,
              )
                ? "active"
                : ""
            }`}
          >
            <Link to="/wallet/vote/producers">{t("common.producers")}</Link>
          </li>
          {config.network_type === "mainnet" ? (
            <li
              className={`${
                ["/wallet/vote/proxies"].includes(location.pathname)
                  ? "active"
                  : ""
              }`}
            >
              <Link to="/wallet/vote/proxies">{t("common.proxies")}</Link>
            </li>
          ) : null}
        </ul>
        <Outlet />
      </div>
    </>
  );
};

export default Vote;
