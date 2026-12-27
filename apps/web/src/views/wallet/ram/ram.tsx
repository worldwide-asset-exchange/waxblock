import { use } from "react";
import { Link, Outlet, useLocation } from "react-router";

import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";

const Ram = () => {
  const { t } = useTranslation();

  const { ramPrice } = use(WalletContext);
  const location = useLocation();

  return (
    <>
      <div className="form_box buy_sell_form active">
        <h2>{t("ram.buySellRam")}</h2>
        <ul className="form_tabs">
          <li
            className={`nav-link ${
              ["/wallet/ram", "/wallet/ram/buy"].includes(location.pathname)
                ? "active"
                : ""
            }`}
          >
            <Link to="/wallet/ram/buy">{t("ram.buyRam")}</Link>
          </li>
          <li
            className={`nav-link ${
              ["/wallet/ram/sell"].includes(location.pathname) ? "active" : ""
            }`}
          >
            <Link to="/wallet/ram/sell">{t("ram.sellRam")}</Link>
          </li>
        </ul>
        <Outlet context={[ramPrice]} />
      </div>
    </>
  );
};

export default Ram;
