import { Link, Outlet, useLocation } from "react-router";

import config from "../../../app/config";
import { useTranslation } from "../../../app/i18n";

const Vote = () => {
  const { t } = useTranslation();

  const { pathname } = useLocation();
  const proxies = pathname.replace(/\/$/, "") === "/wallet/vote/proxies";

  return (
    <div className="form_box vote_form active">
      <h1 className="page-heading">
        {t("common.vote")}{" "}
        <span className="visually-hidden">
          {proxies ? t("common.proxies") : t("common.producers")}
        </span>
      </h1>
      <ul className="form_tabs">
        <li className={proxies ? "" : "active"}>
          <Link
            to="/wallet/vote/producers"
            aria-current={proxies ? undefined : "page"}
          >
            {t("common.producers")}
          </Link>
        </li>
        {config.network_type === "mainnet" && (
          <li className={proxies ? "active" : ""}>
            <Link
              to="/wallet/vote/proxies"
              aria-current={proxies ? "page" : undefined}
            >
              {t("common.proxies")}
            </Link>
          </li>
        )}
      </ul>
      <Outlet />
    </div>
  );
};

export default Vote;
