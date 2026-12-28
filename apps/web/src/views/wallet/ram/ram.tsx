import { use } from "react";
import { Link, Outlet, useLocation } from "react-router";

import ScrollableTabs from "../../../app/components/ui/ScrollableTabs";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";

const Ram = () => {
  const { t } = useTranslation();
  const { ramPrice } = use(WalletContext);
  const { pathname } = useLocation();
  const sell = pathname.replace(/\/+$/, "") === "/wallet/ram/sell";

  return (
    <div className="form_box buy_sell_form active">
      <h1 className="page-heading">
        {t("ram.buySellRam")}{" "}
        <span className="visually-hidden">
          {sell ? t("ram.sellRam") : t("ram.buyRam")}
        </span>
      </h1>
      <ScrollableTabs label={t("ram.buySellRam")} activeTab={pathname}>
        <Link to="/wallet/ram/buy" aria-current={sell ? undefined : "page"}>
          {t("ram.buyRam")}
        </Link>
        <Link to="/wallet/ram/sell" aria-current={sell ? "page" : undefined}>
          {t("ram.sellRam")}
        </Link>
        <Link to="/resources">{t("calculator.link")}</Link>
      </ScrollableTabs>
      <Outlet context={[ramPrice]} />
    </div>
  );
};

export default Ram;
