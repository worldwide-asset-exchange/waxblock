import { useContext } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { WalletContext } from "../../../app/contexts/wallet-context";

const Ram = () => {
  const { ramPrice } = useContext(WalletContext);
  const location = useLocation();

  return (
    <>
      <div className="form_box buy_sell_form active">
        <h2>Buy/Sell RAM</h2>
        <ul className="form_tabs">
          <li
            className={`nav-link ${
              ["/wallet/ram", "/wallet/ram/buy"].includes(location.pathname)
                ? "active"
                : ""
            }`}
          >
            <Link to="/wallet/ram/buy">Buy RAM</Link>
          </li>
          <li
            className={`nav-link ${
              ["/wallet/ram/sell"].includes(location.pathname) ? "active" : ""
            }`}
          >
            <Link to="/wallet/ram/sell">Sell RAM</Link>
          </li>
        </ul>
        <Outlet context={[ramPrice]} />
      </div>
    </>
  );
};

export default Ram;
