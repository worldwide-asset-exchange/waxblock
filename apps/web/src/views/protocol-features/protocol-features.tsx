import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import { LoadingRows } from "../../app/components/table-parts";
import ScrollableTable from "../../app/components/ui/ScrollableTable";
import { useTranslation, numberLocale } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import protocolFeatures from "../../data/protocol-features.json";

const ProtocolFeatures = () => {
  const { t } = useTranslation();

  const { data: activatedProtocolFeatures } = useQuery({
    queryKey: [`activated_protocol_features`],
    queryFn: () => BlockchainApiManager.getActivatedProtocolFeatures(),
  });

  const activatedLabel = t("protocol.activatedCount", {
    count: activatedProtocolFeatures?.activated_protocol_features?.length ?? 0,
  });
  return (
    <>
      <Helmet>
        <title>{t("protocol.protocolFeaturesWaxExplorer")}</title>
      </Helmet>
      <h1 className="visually-hidden">{t("common.protocolFeatures")}</h1>
      <div>
        {/*Tabbing Sec*/}
        <div className="cont_sec tab_sec block_detail">
          <h2>{activatedLabel}</h2>
          <ul className="tabbbing" />
          <ScrollableTable label={activatedLabel} className="tab active">
            <table>
              <tbody>
                <tr>
                  <th>{t("protocol.activationBlock")}</th>
                  <th>{t("protocol.feature")}</th>
                  <th>{t("protocol.featureDescription")}</th>
                </tr>
                {activatedProtocolFeatures &&
                activatedProtocolFeatures.activated_protocol_features ? (
                  <>
                    {activatedProtocolFeatures.activated_protocol_features
                      .slice()
                      .reverse()
                      .map((activatedProtocolFeature) => {
                        const feature = activatedProtocolFeature
                          .specification[0]
                          .value as keyof typeof protocolFeatures;
                        const known = Object.prototype.hasOwnProperty.call(
                          protocolFeatures,
                          feature,
                        );
                        return (
                          <tr key={activatedProtocolFeature.feature_digest}>
                            <td>
                              <Link
                                to={`/block/${activatedProtocolFeature.activation_block_num}`}
                              >
                                {activatedProtocolFeature.activation_block_num.toLocaleString(
                                  numberLocale,
                                  {},
                                )}
                              </Link>
                            </td>
                            <td>
                              {known && protocolFeatures[feature].link ? (
                                <a
                                  href={protocolFeatures[feature].link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {feature}
                                </a>
                              ) : (
                                feature
                              )}

                              <span className="full_w">
                                {activatedProtocolFeature.feature_digest}
                              </span>
                            </td>
                            <td style={{ whiteSpace: "break-spaces" }}>
                              {known && t(`features.${feature}`)}
                            </td>
                          </tr>
                        );
                      })}
                  </>
                ) : (
                  <>{<LoadingRows columns={3} />}</>
                )}
              </tbody>
            </table>
          </ScrollableTable>
        </div>
        {/*Tabbing Sec*/}
        {/*Tabbing Sec*/}
        <div className="cont_sec tab_sec block_detail">
          <h2>{t("protocol.inactiveFeatures")}</h2>
          <ul className="tabbbing" />
          <ScrollableTable
            label={t("protocol.inactiveFeatures")}
            className="tab active"
          >
            <table>
              <tbody>
                <tr>
                  <th>{t("protocol.feature")}</th>
                  <th>{t("protocol.featureDescription")}</th>
                </tr>
                <tr>
                  <td>KV_DATABASE</td>
                  <td>{t("features.KV_DATABASE")}</td>
                </tr>
                <tr>
                  <td>CONFIGURABLE_WASM_LIMITS</td>
                  <td>{t("features.CONFIGURABLE_WASM_LIMITS")}</td>
                </tr>
              </tbody>
            </table>
          </ScrollableTable>
        </div>
        {/*Tabbing Sec*/}
      </div>
    </>
  );
};

export default ProtocolFeatures;
