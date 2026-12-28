import { Helmet } from "react-helmet-async";
import { Link, Outlet, useLocation } from "react-router";

import { useTranslation } from "../../../app/i18n";

const CreateAccount = () => {
  const { t } = useTranslation();

  const location = useLocation();

  return (
    <>
      <Helmet>
        <title>{t("createAccount.createAccountWalletWaxExplorer")}</title>
      </Helmet>
      <h1 className="visually-hidden">{t("wallet.createAccount")}</h1>

      <div className="form_box permission_form active">
        <ul className="form_tabs">
          <li
            className={`nav-link ${
              [
                "/wallet/create-account",
                "/wallet/create-account/advanced",
              ].includes(location.pathname)
                ? "active"
                : ""
            }`}
          >
            <Link to="/wallet/create-account/advanced">
              {t("common.advanced")}
            </Link>
          </li>
        </ul>
        <Outlet />
      </div>
    </>
  );
};

export default CreateAccount;
