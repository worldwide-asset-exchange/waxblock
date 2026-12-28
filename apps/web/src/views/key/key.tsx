import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";
import { Link, useParams } from "react-router";

import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";

const Key = () => {
  const { t } = useTranslation();

  const params = useParams();

  const {
    isLoading,
    error,
    data: keyAccounts,
  } = useQuery({
    queryKey: [`key_accounts`, params.key],
    queryFn: () => BlockchainApiManager.getKeyAccounts(params.key),
    enabled: Boolean(params.key),
  });

  if (!params.key) {
    return (
      <>
        <Helmet>
          <title>{t("key.keyWaxExplorer")}</title>
        </Helmet>
        <h1 className="page-heading">{t("key.noAccountFound")}</h1>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{t("key.keyWaxExplorer")}</title>
      </Helmet>

      <div className="block_detail_sec">
        <div className="cont_sec tab_sec">
          <h1 className="page-heading">{t("key.waxAccounts")}</h1>
          <p>
            {t("key.key")} {params.key}
          </p>

          <table>
            <tbody>
              {isLoading ? <Skeleton /> : null}
              {!isLoading && (error || !keyAccounts?.account_names?.length) ? (
                <tr>
                  <td>{t("key.noAccountsFound")}</td>
                </tr>
              ) : null}
              {keyAccounts?.account_names &&
                keyAccounts.account_names.map((account_name) => (
                  <tr key={account_name}>
                    <td>
                      <Link to={`/account/${account_name}`}>
                        {account_name}
                      </Link>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default Key;
