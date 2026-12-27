import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";

import ImageLoader from "../../../app/components/image-loader";
import { useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { numberFormat } from "../../../app/utilities/format";
import {
  getAssetId,
  getAuthor,
  getCollectionName,
  getImage,
  getName,
  getVideo,
} from "../../../app/utilities/nft";

const NftAssets = () => {
  const { t } = useTranslation();

  const params = useParams();
  const [filterCollections, setFilterCollections] = useState(
    () => new Set<string>(),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nfts, setNfts] = useState(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    BlockchainApiManager.getNfts(params.account, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setNfts(data);
        setIsLoading(false);
      })
      .catch((fetchError) => {
        if (controller.signal.aborted || fetchError?.name === "AbortError") {
          return;
        }
        setError(fetchError);
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [params.account]);

  const collections = useMemo(() => {
    if (!nfts) return [];

    const collections = [];
    nfts.data.forEach((nft) => {
      const newCollection =
        nft.contract === "atomicassets"
          ? nft.collection.collection_name
          : nft.category;
      const collection = collections.find(
        (collection) => collection === newCollection,
      );
      if (!collection) {
        collections.push(newCollection);
      }
    });

    return collections;
  }, [nfts]);

  const filteredNfts = useMemo(() => {
    if (!nfts) return [];

    return nfts.data.filter((nft) => {
      const collection =
        nft.contract === "atomicassets"
          ? nft.collection.collection_name
          : nft.category;
      return filterCollections.size ? filterCollections.has(collection) : true;
    });
  }, [nfts, filterCollections]);

  const itemsPerPage = 20;

  const pageCount = useMemo(
    () => Math.ceil(filteredNfts.length / itemsPerPage),
    [filteredNfts.length, itemsPerPage],
  );

  const currentItems = useMemo(
    () => filteredNfts.slice(0, page * itemsPerPage),
    [filteredNfts, page, itemsPerPage],
  );

  const handlePageClick = (page) => {
    setPage(page);
  };

  return (
    <>
      {isLoading ? <p>{t("account.loading")}</p> : null}

      {error ? <p>{t("account.errorFetching")}</p> : null}

      {nfts ? (
        <>
          <h3>
            {t("account.nftCount", {
              shown: numberFormat(filteredNfts.length),
              total: numberFormat(nfts.total),
            })}
          </h3>

          {filterCollections.size ? (
            <>
              <h3>{t("account.filteredCollections")}</h3>
              <p>{[...filterCollections].join(", ")}</p>
            </>
          ) : null}
          <h3>{t("account.filterByCollection")}</h3>
          {collections.map((collection) => (
            <button
              type="button"
              className={`more_btn ${
                filterCollections.has(collection) ? "active" : ""
              }`}
              style={{
                marginBottom: "10px",
                padding: "10px",
                width: "auto",
                cursor: "pointer",
                marginRight: "10px",
                fontSize: "12px",
                lineHeight: "14px",
                background: filterCollections.has(collection)
                  ? "#7D70F6"
                  : "#404047",
              }}
              key={collection}
              onClick={() => {
                setFilterCollections((filterCollections) => {
                  const next = new Set(filterCollections);
                  if (!next.delete(collection)) next.add(collection);
                  return next;
                });
                setPage(1);
              }}
            >
              {collection}
            </button>
          ))}

          <div className="assets_tiles">
            {currentItems.map((nft) => (
              <div
                className="assets_tile"
                key={`${nft.contract}:${getAssetId(nft)}`}
              >
                <figure
                  style={{
                    height: "250px",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  {getImage(nft) ? (
                    <>
                      <ImageLoader
                        src={getImage(nft)}
                        style={{
                          maxHeight: "250px",
                          maxWidth: "250px" /*verticalAlign: "unset"*/,
                        }}
                        className="card-img-top"
                      />
                    </>
                  ) : null}
                  {!getImage(nft) && getVideo(nft) ? (
                    <video
                      controls
                      style={{
                        maxHeight: "250px",
                        maxWidth: "250px" /*width: "100%"*/,
                      }}
                      className="card-img-top"
                    >
                      <source src={getVideo(nft)} type="video/mp4" />
                    </video>
                  ) : null}
                  {!getImage(nft) && !getVideo(nft) ? (
                    <img
                      src={`/no-image.png`}
                      alt=""
                      style={{
                        maxHeight: "250px",
                        maxWidth: "250px" /*verticalAlign: "unset"*/,
                      }}
                      className="card-img-top"
                    />
                  ) : null}
                </figure>
                <div className="text_row">
                  <h3>
                    <span>{getName(nft)}</span>
                  </h3>
                </div>
                <div className="text_row">
                  <h3>
                    <span>
                      {t("account.id")} {getAssetId(nft)}
                    </span>
                  </h3>
                </div>
                <div className="text_row">
                  <h3>
                    <span>
                      {" "}
                      {t("account.collection")} {getCollectionName(nft)}
                    </span>
                  </h3>
                </div>
                <div className="text_row">
                  <h3>
                    <span>
                      {t("account.author")}{" "}
                      <Link to={`/account/${getAuthor(nft)}`}>
                        {getAuthor(nft)}
                      </Link>
                    </span>
                  </h3>
                </div>
              </div>
            ))}
          </div>
          {page + 1 <= pageCount ? (
            <div style={{ textAlign: "center" }}>
              <button
                type="button"
                className="more_btn"
                onClick={() => {
                  handlePageClick(page + 1);
                }}
              >
                {t("common.viewMore")}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
};

export default NftAssets;
