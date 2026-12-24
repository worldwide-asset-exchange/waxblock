import { use } from "react";
import { Helmet } from "react-helmet-async";
import { Outlet } from "react-router";

import { WalletContext } from "../../../app/contexts/wallet-context";
import AccountPermissions from "../components/account-permissions";
import WalletTabs from "../components/wallet-tabs";

const Permissions = () => {
  const wallet = use(WalletContext);
  const { session } = wallet;
  const { account, accInfo } = wallet.walletAccount;

  const permissions = account ? account.permissions : null;
  const linkAuth = accInfo ? accInfo.linkauth : null;

  return (
    <>
      <Helmet>
        <title>Permissions | Wallet - WAX Explorer</title>
      </Helmet>

      <div className="form_box permission_form active">
        <WalletTabs
          label="Wallet permissions"
          base="/wallet/permissions"
          tabs={[
            ["basic", "Simple"],
            ["advanced", "Advanced"],
            ["link-auth", "Link Auth"],
          ]}
        />
        <Outlet />
      </div>
      {session ? (
        <div className="tab_sec">
          <ul className="tabbbing">
            <li className="active">
              <a href="#currentPermission">Current Permission</a>
            </li>
            {/* <li>
              <a href="#tab2">New Permissions</a>
            </li> */}
          </ul>
          <div
            className="tab listing currentPermission active"
            id="currentPermission"
            style={{ color: "#fff" }}
          >
            <AccountPermissions permissions={permissions} linkAuth={linkAuth} />
          </div>
        </div>
      ) : null}
    </>
  );
};

export default Permissions;
