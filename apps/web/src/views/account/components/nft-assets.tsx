import { Combobox } from "@base-ui/react/combobox";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import { use, useMemo, useRef } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";

import Pagination from "../../../app/components/ui/Pagination";
import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { numberLocale, useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { getNftInventoryPrices } from "../../../app/services/nftInventoryPrices";
import {
  formatUsdBalance,
  positivePrice,
} from "../../../app/utilities/account-prices";
import { numberFormat } from "../../../app/utilities/format";
import {
  getAssetInfo,
  getCollectionName,
  type NftRow,
} from "../../../app/utilities/nft";
import AssetMedia from "../../nft/asset-media";

// A full page fits 2, 3, 4 or 6 columns without changing page links on resize.
const pageSize = 24;

export default function NftAssets() {
  const { t } = useTranslation();
  const { account } = useParams();
  const { atomicassets } = config.endpoints.nfts;
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["nfts", config.network, account],
    queryFn: ({ signal }) => BlockchainApiManager.getNfts(account, { signal }),
    enabled: Boolean(account && atomicassets),
  });

  if (!atomicassets) return <p role="status">{t("nft.unavailable")}</p>;
  if (isPending) return <p role="status">{t("account.loading")}</p>;
  return (
    <div className="nft-view nft-gallery">
      {isError && (
        <div
          className="nft-toolbar nft-notice"
          role={data ? "status" : "alert"}
        >
          {data ? t("nft.refreshError") : t("nft.galleryError")}
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {data &&
        (data.data.length ? (
          <Gallery rows={data.data} total={data.total} />
        ) : (
          <p role="status">{t("nft.noNftsFound")}</p>
        ))}
    </div>
  );
}

function Gallery({ rows, total }: { rows: NftRow[]; total: number }) {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const resultsRef = useRef<HTMLDivElement>(null);
  const selected = new Set(search.getAll("nftCollection").filter(Boolean));
  const filtered = selected.size
    ? rows.filter((row) => selected.has(getCollectionName(row)))
    : rows;
  const pageCount = Math.ceil(filtered.length / pageSize);
  const requested = Number(search.get("nftPage"));
  const page =
    Number.isSafeInteger(requested) && requested > 0 && pageCount
      ? Math.min(requested, pageCount) - 1
      : 0;
  const start = page * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  function update(filters: Set<string>, nextPage = 0) {
    const params = new URLSearchParams(search);
    params.delete("nftCollection");
    for (const name of filters) params.append("nftCollection", name);
    params.delete("nftPage");
    if (nextPage) params.set("nftPage", String(nextPage + 1));
    navigate({ search: params.toString(), hash }, { replace: true });
  }

  const pagination = pageCount > 1 && (
    <Pagination
      page={page}
      pageCount={pageCount}
      ariaLabel={t("nft.pages")}
      onPageChange={(next) => {
        update(selected, next);
        resultsRef.current?.focus({ preventScroll: true });
        resultsRef.current?.scrollIntoView({ block: "start" });
      }}
    />
  );

  return (
    <>
      {total > rows.length && (
        <p role="status">
          {t("nft.partial", {
            loaded: numberFormat(rows.length),
            total: numberFormat(total),
          })}
        </p>
      )}
      <CollectionFilters rows={rows} selected={selected} onChange={update} />
      <div ref={resultsRef} tabIndex={-1} className="nft-toolbar nft-results">
        <span role="status">
          {visible.length
            ? t("nft.range", {
                first: numberFormat(start + 1),
                last: numberFormat(start + visible.length),
                total: numberFormat(filtered.length),
              })
            : t("nft.noMatches")}
        </span>
        {pagination}
      </div>
      <ul className="nft-grid" aria-label={t("account.nftAssets")}>
        {visible.map((row, offset) => {
          const info = getAssetInfo(row);
          const key = info.id
            ? `${info.type}:${info.id}`
            : `missing:${start + offset}`;
          return <AssetCard key={key} row={row} info={info} />;
        })}
      </ul>
      {pagination}
    </>
  );
}

function CollectionFilters({
  rows,
  selected,
  onChange,
}: {
  rows: NftRow[];
  selected: Set<string>;
  onChange: (filters: Set<string>) => void;
}) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { collections, counts, atomicCollections } = useMemo(() => {
    const counts = new Map<string, number>();
    const atomicCollections = new Set<string>();
    for (const row of rows) {
      const name = getCollectionName(row);
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
      if (row.contract === "atomicassets") atomicCollections.add(name);
    }
    return {
      collections: [...counts.keys()].sort(
        (a, b) =>
          counts.get(b)! - counts.get(a)! || a.localeCompare(b, numberLocale),
      ),
      counts,
      atomicCollections,
    };
  }, [rows]);

  if (!collections.length && !selected.size) return null;
  const names = [...selected];
  const summary = names.join(", ") || t("nft.allCollections");

  return (
    <div className="nft-toolbar">
      <Combobox.Root
        multiple
        autoHighlight
        items={collections}
        value={names}
        onValueChange={(values) =>
          onChange(new Set(values.filter((name) => counts.has(name))))
        }
      >
        <Combobox.Label className="nft-collection-label">
          {t("account.filterByCollection")}
        </Combobox.Label>
        <Combobox.Trigger
          ref={triggerRef}
          className="nft-collection-trigger"
          title={summary}
        >
          <span>{summary}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner
            className="wb-combobox-positioner"
            align="start"
            sideOffset={5}
          >
            <Combobox.Popup className="nft-collection-popup">
              <Combobox.Input
                aria-label={t("nft.searchCollections")}
                placeholder={t("nft.searchCollections")}
              />
              <Combobox.Empty>{t("nft.noCollections")}</Combobox.Empty>
              <Combobox.List>
                {(name: string, index) => (
                  <Combobox.Item key={name} index={index} value={name}>
                    <span>
                      <bdi>{name}</bdi> ({numberFormat(counts.get(name))})
                    </span>
                    <Combobox.ItemIndicator>
                      <Check size={16} aria-hidden="true" />
                    </Combobox.ItemIndicator>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
      {selected.size > 0 && (
        <button
          type="button"
          onClick={() => {
            onChange(new Set());
            triggerRef.current?.focus();
          }}
        >
          {t("account.resetFilters")}
        </button>
      )}
      {config.network_type === "mainnet" && atomicCollections.size > 0 && (
        <InventoryValue collections={atomicCollections} selected={selected} />
      )}
    </div>
  );
}

function InventoryValue({
  collections,
  selected,
}: {
  collections: Set<string>;
  selected: Set<string>;
}) {
  const { t } = useTranslation();
  const { account } = useParams();
  const price = positivePrice(use(WalletContext)?.tokenPrice);
  const { data, isError } = useQuery({
    queryKey: ["nftInventoryPrices", config.network, account],
    queryFn: ({ signal }) => getNftInventoryPrices(account!, signal),
    retry: false,
    staleTime: 60_000,
  });
  if (!data || isError) return null;

  let units = 0n;
  for (const name of collections) {
    if (!selected.size || selected.has(name)) units += data.get(name) ?? 0n;
  }
  const amount = Number(units) / 10 ** config.token_precision;
  if (!amount || !Number.isFinite(amount)) return null;
  const value = amount.toLocaleString(numberLocale, {
    maximumFractionDigits:
      amount >= 1000 ? 0 : amount < 0.01 ? config.token_precision : 2,
  });
  return (
    <div className="nft-estimate" title={t("nft.estimateSource")}>
      {t("nft.estimatedValue")}{" "}
      <strong>
        <bdi>
          {value} {config.token_symbol}
        </bdi>
      </strong>
      {price && <bdi> ({formatUsdBalance(amount, price)})</bdi>}
    </div>
  );
}

function AssetCard({
  row,
  info,
}: {
  row: NftRow;
  info: ReturnType<typeof getAssetInfo>;
}) {
  const { t } = useTranslation();
  const { id, type, name, collection, author, mint } = info;
  const title = name || t("nft.unnamedCard");
  const to = id ? `/nft/${type}/${id}` : undefined;
  return (
    <li>
      <AssetMedia row={row} name={title} to={to} />
      {mint && (
        <bdi className="nft-mint" dir="ltr" aria-hidden={!!to}>
          #{mint}
        </bdi>
      )}
      <div className="nft-caption">
        {collection && <bdi>{collection}</bdi>}
        <strong>
          {to ? (
            <Link
              to={to}
              aria-label={
                mint ? t("nft.cardWithMint", { title, mint }) : undefined
              }
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </strong>
        {author && (
          <span>
            {t("account.author")}{" "}
            <Link to={`/account/${author}`}>{author}</Link>
          </span>
        )}
      </div>
    </li>
  );
}
