import { useQuery } from "@tanstack/react-query";
import Skeleton from "react-loading-skeleton";
import { Link, useParams } from "react-router";

import ImageLoader from "../../app/components/image-loader";
import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import {
  getAssetId,
  getAuthor,
  getCollectionName,
  getImage,
  getImmutableData,
  getMutableData,
  getName,
  getOwner,
  getSchemaName,
  getTemplateId,
  getVideo,
  isBurnable,
  isTransferable,
} from "../../app/utilities/nft";

const Nft = () => {
  const { t } = useTranslation();

  const params = useParams();

  const { isLoading, data: nft } = useQuery({
    queryKey: [`nft`, params.assetType, params.assetId],
    queryFn: () =>
      BlockchainApiManager.getNft(params.assetType, params.assetId),
  });

  // if (!nft) return "Loading...";
  if (!params.assetType || !params.assetId) {
    return <h2>{t("nft.noNftsFound")}</h2>;
  }

  return (
    <>
      <div className="row">
        <AssetMedia isLoading={isLoading} nft={nft} />
        <div className="col-md-10">
          <h5 className="card-title">{getName(nft)}</h5>
          <ul>
            <li>
              {t("nft.assetId")} {nft ? getAssetId(nft) : <Skeleton />}
            </li>
            <li>
              {t("nft.owner")}{" "}
              {nft ? (
                <Link to={`/account/${getOwner(nft)}`}>{getOwner(nft)}</Link>
              ) : (
                <Skeleton />
              )}
            </li>
            <li>
              {t("nft.author")}{" "}
              {nft ? (
                <Link to={`/account/${getAuthor(nft)}`}>{getAuthor(nft)}</Link>
              ) : (
                <Skeleton />
              )}
            </li>
            <li>
              {t("nft.collection")}{" "}
              {nft ? getCollectionName(nft) : <Skeleton />}
            </li>
            <li>
              {t("nft.schema")} {nft ? getSchemaName(nft) : <Skeleton />}
            </li>
            <li>
              {t("nft.templateId")} {nft ? getTemplateId(nft) : <Skeleton />}
            </li>
          </ul>
          {isTransferable ? (
            <span className="badge bg-warning">{t("nft.transferrable")}</span>
          ) : null}
          {isBurnable ? (
            <span className="badge bg-danger">{t("nft.burnable")}</span>
          ) : null}
        </div>
      </div>
      <AssetData nft={nft} />
    </>
  );
};

export default Nft;

function AssetData({ nft }) {
  const { t } = useTranslation();

  return (
    <div className="row">
      {nft && getImmutableData(nft) ? (
        <div className="col-md-6">
          <h5>{t("nft.immutableProperties")}</h5>
          <table>
            <tbody>
              {nft &&
                getImmutableData(nft) &&
                Object.keys(getImmutableData(nft)).map((idataKey) => (
                  <tr key={idataKey}>
                    <td>{idataKey}</td>
                    <td>{getImmutableData(nft)[idataKey]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {nft && getMutableData(nft) ? (
        <div className="col-md-6">
          <h5>{t("nft.mutableProperties")}</h5>
          <table>
            <tbody>
              {nft &&
                getMutableData(nft) &&
                Object.keys(getMutableData(nft)).map((mdataKey) => (
                  <tr key={mdataKey}>
                    <td>{mdataKey}</td>
                    <td>{getMutableData(nft)[mdataKey]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function AssetMedia({ isLoading, nft }) {
  return (
    <div className="col-md-2">
      {isLoading ? <Skeleton /> : null}

      {nft && getImage(nft) ? (
        <ImageLoader src={getImage(nft)} style={{ width: "150px" }} />
      ) : // <img src={getImage(nft)} alt="" style={{ width: "150px" }} onError={(e)=>{e.target.onerror = null; e.target.src="/no-image.png"}} />
      null}
      {nft && !getImage(nft) && getVideo(nft) ? (
        <video controls style={{ width: "150px" }}>
          <source src={getVideo(nft)} type="video/mp4" />
        </video>
      ) : null}
    </div>
  );
}
