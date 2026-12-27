import { useState } from "react";
import { Link } from "react-router";

import Icon from "../../../app/components/ui/Icon";
import { useTranslation } from "../../../app/i18n";
import { formatPublicKey } from "../../../app/utilities/keys";

const AccountPermission = ({ permission, linkAuth, parentPermission }) => {
  const { t } = useTranslation();

  const authItemStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  };

  const linkedAuths =
    linkAuth &&
    linkAuth.filter(
      (linkedAuth) => linkedAuth.requirement === permission.perm_name,
    );

  const [toggleFormatKeys, setToggleFormatKeys] = useState([]);

  return (
    <>
      <div>
        <h5>
          {permission.perm_name} ({permission.required_auth.threshold})
        </h5>
        <ul>
          {[
            ...(permission.required_auth.accounts ?? []),
            ...(permission.required_auth.keys ?? []),
            ...(permission.required_auth.waits ?? []),
          ].map((requiredAuthData, index) => (
            <li key={JSON.stringify(requiredAuthData)}>
              {requiredAuthData.permission ? (
                <span style={authItemStyle}>
                  <span>+{requiredAuthData.weight}</span>
                  <Icon name="user" />
                  <a href={`/account/${requiredAuthData.permission.actor}`}>
                    {requiredAuthData.permission.actor}
                  </a>
                  &nbsp;@{requiredAuthData.permission.permission}
                </span>
              ) : null}
              {requiredAuthData.key ? (
                <span style={authItemStyle}>
                  <span>+{requiredAuthData.weight}</span>
                  <button
                    type="button"
                    aria-label={t("wallet.togglePublicKeyFormat")}
                    style={{ cursor: "pointer" }}
                    onClick={() => {
                      setToggleFormatKeys((previous) => {
                        const next = [...previous];
                        next[index] =
                          previous[index] === requiredAuthData.key
                            ? null
                            : requiredAuthData.key;
                        return next;
                      });
                    }}
                  >
                    <Icon name="key" />
                  </button>
                  <Link to={`/key/${requiredAuthData.key}`}>
                    {toggleFormatKeys[index] &&
                    toggleFormatKeys[index] === requiredAuthData.key
                      ? requiredAuthData.key
                      : formatPublicKey(requiredAuthData.key)}
                  </Link>
                </span>
              ) : null}
              {requiredAuthData.wait_sec ? (
                <span style={authItemStyle}>
                  <span>+{requiredAuthData.weight}</span>
                  <Icon name="clock" />
                  <span>{requiredAuthData.wait_sec}</span>
                </span>
              ) : null}
              <br style={{ paddingBottom: 5 }} />
            </li>
          ))}
        </ul>
        {linkedAuths && linkedAuths.length ? (
          <ul
            className="linked-permissions-bg"
            style={{ marginTop: 0, padding: "13px 15px 10px" }}
          >
            {linkedAuths.map((linkedAuth) => (
              <li key={`${linkedAuth.code}:${linkedAuth.type}`}>
                {linkedAuth.code}::{linkedAuth.type}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {permission.children.length > 0 ? (
        <>
          <div>
            <div style={{ position: "relative" }}>
              <ul>
                {permission.children.map((childrenPermission) => (
                  <li key={childrenPermission.perm_name}>
                    <AccountPermission
                      permission={childrenPermission}
                      linkAuth={linkAuth}
                      parentPermission={permission}
                    />
                  </li>
                ))}
              </ul>
              <div className="children-line"></div>
            </div>
          </div>
          <div className="mask-line"></div>
        </>
      ) : null}

      {parentPermission &&
      parentPermission.children[parentPermission.children.length - 1] &&
      parentPermission.children[parentPermission.children.length - 1]
        .perm_name === permission.perm_name ? (
        <div className="mask-line"></div>
      ) : null}
    </>
  );
};

export default AccountPermission;
