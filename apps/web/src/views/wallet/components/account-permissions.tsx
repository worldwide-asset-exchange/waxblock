import Icon from "../../../app/components/ui/Icon";
import { useTranslation } from "../../../app/i18n";
import { getPermissionsTree } from "../../../app/utilities/account";
import AccountPermission from "./account-permission";

const AccountPermissions = ({ permissions, linkAuth }) => {
  const { t } = useTranslation();

  const permissionsTree = permissions ? getPermissionsTree(permissions) : [];

  return (
    <>
      <div className="listing-wrapper">
        {/* <ul>
          <li>
            <div>
              <h5> owner (3) </h5>             
            </div>
            <div>
              <ul>
                <li>
                  <div>
                    <h5> active (2) </h5>                   
                  </div>
                  <div className="mask-line" />
                </li>
              </ul>
              <div className="children-line" />
            </div>
            <div className="mask-line" />
          </li>
        </ul> */}

        <ul>
          {permissionsTree.map((permission) => (
            <li key={permission.perm_name}>
              <AccountPermission
                permission={permission}
                linkAuth={linkAuth}
                parentPermission={null}
              />
            </li>
          ))}
        </ul>
        <div style={{ marginTop: 25, marginBottom: 15 }}>
          <div style={{ display: "inline-block", verticalAlign: "top" }}>
            <b>{t("wallet.note")}</b>
          </div>
          <div style={{ display: "inline-block", marginLeft: 10 }}>
            {" "}
            {t("wallet.pubK1KeysAreTheNewFormat")}
            <span>
              {" "}
              {t("wallet.andAreInterchangeableWithTheOldFormat")}
            </span>. <br /> {t("wallet.clickOnThe")} <Icon name="key" />{" "}
            {t("wallet.iconToSeeTheOldFormat")}{" "}
          </div>
        </div>
      </div>
    </>
  );
};

export default AccountPermissions;
