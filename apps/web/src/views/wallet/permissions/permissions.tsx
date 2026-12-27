import { use } from "react";
import { Helmet } from "react-helmet-async";
import { Outlet } from "react-router";

import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import AccountPermissions from "../components/account-permissions";
import WalletTabs from "../components/wallet-tabs";

const Permissions = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const { account, accInfo } = wallet.walletAccount;

  const permissions = account ? account.permissions : null;
  const linkAuth = accInfo ? accInfo.linkauth : null;

  return (
    <>
      <Helmet>
        <title>{t("permissions.permissionsWalletWaxExplorer")}</title>
      </Helmet>

      <div className="form_box permission_form active">
        <WalletTabs
          label={t("permissions.walletPermissions")}
          base="/wallet/permissions"
          tabs={[
            ["basic", t("permissions.simple")],
            ["advanced", t("common.advanced")],
            ["link-auth", t("permissions.linkAuth")],
          ]}
        />
        <Outlet />
      </div>
      {session ? (
        <div className="tab_sec">
          <ul className="tabbbing">
            <li className="active">
              <a href="#currentPermission">
                {t("permissions.currentPermission")}
              </a>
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
