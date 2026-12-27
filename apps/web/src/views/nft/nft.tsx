import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router";

import { Fact } from "../../app/components/blockchain/detail-summary";
import config from "../../app/config";
import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { formatTimestamp } from "../../app/utilities/date";
import {
  getAssetInfo,
  getAttributes,
  numericId,
  type NftRow,
} from "../../app/utilities/nft";
import AssetMedia from "./asset-media";

export default function Nft() {
  const { t } = useTranslation();
  const { assetType, assetId } = useParams();
  if (
    (assetType !== "atomicassets" && assetType !== "simpleassets") ||
    !numericId(assetId)
  )
    return (
      <div className="cont_sec nft-view" role="status">
        {t("nft.notFound")}
      </div>
    );
  if (!config.endpoints.nfts[assetType])
    return (
      <div className="cont_sec nft-view" role="status">
        {t("nft.unavailable")}
      </div>
    );
  return <AssetLookup assetType={assetType} assetId={assetId} />;
}

function AssetLookup({
  assetType,
  assetId,
}: {
  assetType: string;
  assetId: string;
}) {
  const { t } = useTranslation();
  const { data, isPending, isError, isFetching, refetch } =
    useQuery<NftRow | null>({
      queryKey: ["nft", config.network, assetType, assetId],
      queryFn: async () => {
        try {
          const row = await BlockchainApiManager.getNft(assetType, assetId);
          return row && getAssetInfo(row).id === assetId ? row : null;
        } catch (error) {
          // AtomicAssets can return 416. A bare 404 can mean a missing endpoint.
          if (
            (error as { data?: { message?: string } })?.data?.message ===
            "Asset not found"
          )
            return null;
          throw error;
        }
      },
    });

  return (
    <article className="cont_sec nft-view nft-detail">
      {isError && (
        <div className="nft-toolbar" role={data ? "status" : "alert"}>
          {data ? t("nft.refreshError") : t("nft.detailError")}
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {data ? (
        <AssetDetails row={data} />
      ) : (
        !isError && (
          <p role="status">
            {isPending ? t("account.loading") : t("nft.notFound")}
          </p>
        )
      )}
    </article>
  );
}

function AssetDetails({ row }: { row: NftRow }) {
  const { t } = useTranslation();
  const info = getAssetInfo(row);
  const { id, type, name, burnedBy, mint } = info;
  const title = name || t("nft.unnamed", { id });
  const template = numericId(row.template?.template_id);
  const block = numericId(row.minted_at_block);
  const minted = formatTimestamp(
    Number(numericId(row.minted_at_time)),
    "MMM dd yyyy, HH:mm:ss 'UTC'",
    true,
  );

  return (
    <>
      <Helmet>
        <title>{t("nft.pageTitle", { name: title })}</title>
      </Helmet>
      <div className="nft-overview">
        <AssetMedia key={type + id} row={row} name={title} />
        <div>
          <h1>{title}</h1>
          <dl className="nft-facts">
            <Fact label={t("nft.assetId")}>
              <bdi dir="ltr">{id}</bdi>
            </Fact>
            <Fact label={t("common.contract")}>
              <Link to={`/account/${type}`}>{type}</Link>
            </Fact>
            <Ownership info={info} />
            {typeof row.schema?.schema_name === "string" &&
              row.schema.schema_name && (
                <Fact label={t("nft.schema")}>{row.schema.schema_name}</Fact>
              )}
            {template && <Fact label={t("nft.templateId")}>{template}</Fact>}
            {mint && <Fact label={t("nft.mint")}>#{mint}</Fact>}
            {minted && <Fact label={t("nft.minted")}>{minted}</Fact>}
            {block && (
              <Fact label={t("nft.mintBlock")}>
                <Link to={`/block/${block}`}>{block}</Link>
              </Fact>
            )}
          </dl>
          {type === "atomicassets" && !burnedBy && (
            <div className="nft-badges">
              {row.is_transferable === true && (
                <span>{t("nft.transferable")}</span>
              )}
              {row.is_burnable === true && <span>{t("nft.burnable")}</span>}
            </div>
          )}
        </div>
      </div>
      <AssetAttributes row={row} />
    </>
  );
}

function Ownership({ info }: { info: ReturnType<typeof getAssetInfo> }) {
  const { t } = useTranslation();
  const { owner, burnedBy, author, collection } = info;
  const account = burnedBy || owner;
  return (
    <>
      <Fact label={burnedBy ? t("nft.burnedBy") : t("nft.owner")}>
        {account ? <Link to={`/account/${account}`}>{account}</Link> : null}
      </Fact>
      {author && (
        <Fact label={t("nft.author")}>
          <Link to={`/account/${author}`}>{author}</Link>
        </Fact>
      )}
      {collection && (
        <Fact label={t("nft.collection")}>
          {owner ? (
            <Link
              to={{
                pathname: `/account/${owner}`,
                search: new URLSearchParams({
                  nftCollection: collection,
                }).toString(),
                hash: "#nft-assets",
              }}
              title={t("nft.viewCollection", { owner })}
            >
              {collection}
            </Link>
          ) : (
            collection
          )}
        </Fact>
      )}
    </>
  );
}

function AssetAttributes({ row }: { row: NftRow }) {
  const { t } = useTranslation();
  const attributes = getAttributes(row);
  const groups = [
    { label: t("nft.templateProperties"), entries: attributes.template },
    { label: t("nft.immutableProperties"), entries: attributes.immutable },
    { label: t("nft.mutableProperties"), entries: attributes.mutable },
    { label: t("nft.properties"), entries: attributes.other },
  ];

  return groups.map(
    ({ label, entries }) =>
      entries.length > 0 && (
        <section key={label}>
          <h2>{label}</h2>
          <dl className="nft-attributes">
            {entries.map(([key, value]) => (
              <Fact key={key} label={key}>
                {value == null || value === "" ? (
                  t("common.none")
                ) : typeof value === "object" ? (
                  <code>{JSON.stringify(value, null, 2)}</code>
                ) : (
                  String(value)
                )}
              </Fact>
            ))}
          </dl>
        </section>
      ),
  );
}
