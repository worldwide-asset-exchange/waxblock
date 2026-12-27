import { getMediaUrl } from "./media";

type Attributes = Record<string, unknown>;
type Id = string | number;

// SimpleAssets responses can omit the contract and use camelCase IDs.
export type NftRow = {
  contract?: string;
  owner?: string | null;
  burned_by_account?: string | null;
  assetId?: Id;
  author?: string;
  category?: string;
  idata?: Attributes;
  mdata?: Attributes;
  asset_id?: Id;
  name?: string;
  collection?: { collection_name?: string; author?: string };
  schema?: { schema_name?: string };
  template?: {
    template_id?: Id;
    immutable_data?: Attributes;
    mutable_data?: Attributes;
  };
  template_mint?: Id;
  minted_at_block?: Id;
  minted_at_time?: Id;
  is_transferable?: boolean;
  is_burnable?: boolean;
  data?: Attributes;
  immutable_data?: Attributes;
  mutable_data?: Attributes;
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

function accountName(value: unknown) {
  const name = text(value);
  return /^(?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?$/.test(name) ? name : "";
}

export const numericId = (value?: Id) =>
  typeof value === "string"
    ? /^\d+$/.test(value)
      ? value
      : ""
    : Number.isSafeInteger(value) && value >= 0
      ? String(value)
      : "";

export function getCollectionName(row: NftRow) {
  return text(
    row.contract === "atomicassets"
      ? row.collection?.collection_name
      : row.category,
  );
}

function property(row: NftRow, key: string) {
  if (row.contract !== "atomicassets")
    return text(row.idata?.[key]) || text(row.mdata?.[key]);

  return (
    text(row.data?.[key]) ||
    text(row.mutable_data?.[key]) ||
    text(row.immutable_data?.[key]) ||
    text(row.template?.immutable_data?.[key])
  );
}

export function getImage(row: NftRow) {
  return getMediaUrl(property(row, "img"));
}

export function getVideo(row: NftRow) {
  return getMediaUrl(property(row, "video"));
}

export function getAssetInfo(row: NftRow) {
  const atomic = row.contract === "atomicassets";
  const burnedBy = atomic ? accountName(row.burned_by_account) : "";
  return {
    id: numericId(atomic ? row.asset_id : row.assetId),
    type: atomic ? "atomicassets" : "simpleassets",
    name: (atomic && text(row.name)) || property(row, "name"),
    collection: getCollectionName(row),
    author: atomic ? "" : accountName(row.author),
    owner: burnedBy ? "" : accountName(row.owner),
    burnedBy,
    mint:
      atomic && Number(row.template_mint) > 0
        ? numericId(row.template_mint)
        : "",
  };
}

export function getAttributes(row: NftRow) {
  const entries = (data?: Attributes) =>
    data && typeof data === "object" && !Array.isArray(data)
      ? Object.entries(data)
      : [];

  const atomic = row.contract === "atomicassets";
  const immutable = entries(atomic ? row.immutable_data : row.idata);
  const mutable = atomic
    ? [
        ...new Map([
          ...entries(row.template?.mutable_data),
          ...entries(row.mutable_data),
        ]),
      ]
    : entries(row.mdata);
  const template = entries(row.template?.immutable_data);
  return {
    template,
    immutable,
    mutable,
    other:
      atomic && !template.length && !immutable.length && !mutable.length
        ? entries(row.data)
        : [],
  };
}
