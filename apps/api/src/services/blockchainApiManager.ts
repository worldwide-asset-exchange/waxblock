import config from "../config/config.js";
import FetchManager from "./fetchManager.js";
import { getPool as providers } from "./roundRobin.js";
import type { ChainBlock, ChainInfo } from "../types/chain.js";

// Every chain and NFT endpoint variable may hold a provider list (see services/roundRobin.ts).
// getPool() returns one shared round robin per configured value.
interface TableRowsParams {
    code?: string;
    scope?: string;
    table?: string;
    lower_bound?: string | number | null;
    upper_bound?: string | number | null;
    index_position?: number;
    key_type?: string;
    limit?: number;
    reverse?: boolean;
    json?: boolean;
    show_payer?: boolean;
}

interface TableRows<Row> {
    rows: Row[];
    more?: boolean;
    next_key?: string;
}

interface AssetCount {
    data: number | string;
    query_time: number | string;
}

const COUNT_TIMEOUT_MS = 30 * 1000;
const isUnknownBlock = (error: unknown) => {
    const body = error instanceof FetchManager.CustomError ? error.data?.body : undefined;
    return !!(body && body.error && (body.error.code === 3100002 || body.error.name === "unknown_block_exception"));
};


const BlockchainApiManager = {
    getInfo() {
        return FetchManager.get<ChainInfo>(providers(config.endpoints.state), {
            path: "/v1/chain/get_info",
        });
    },
    getBlock(blockId: number | string | undefined) {
        return FetchManager.post<ChainBlock>(providers(config.endpoints.block), {
            path: "/v1/chain/get_block",
            data: {block_num_or_id: blockId},
            // The head block number comes from one provider and get_block may go to another
            // that is one or two blocks behind. Its "unknown block" answer is not a failure.
            tryNextOn: isUnknownBlock,
        });
    },
    getTransaction(txnId: string) {
        return FetchManager.post(
                providers(config.endpoints.transaction),
                {
                    path: "/v1/history/get_transaction",
                    data: {id: txnId, block_num_hint: 0},
                }
        );
    },
    getAbi(account_name: string) {
        return FetchManager.post(providers(config.endpoints.state), {
            path: "/v1/chain/get_abi",
            data: {account_name: account_name},
        });
    },
    getAccount(account_name: string) {
        return FetchManager.post(providers(config.endpoints.state), {
            path: "/v1/chain/get_account",
            data: {account_name: account_name},
        });
    },
    getActions(params: Partial<{ account_name: string; offset: number; pos: number }>) {
        return FetchManager.post(providers(config.endpoints.history), {
            path: "/v1/history/get_actions",
            data: Object.assign(
                    {
                        account_name: "",
                        offset: -100,
                        pos: -1,
                    },
                    params
                    ),
        });
    },
    getTableRows<Row>(params: TableRowsParams) {
        return FetchManager.post<TableRows<Row>>(providers(config.endpoints.history), {
            path: "/v1/chain/get_table_rows",
            data: Object.assign(
                    {
                        code: "",
                        scope: "",
                        table: "",
                        lower_bound: "",
                        upper_bound: "",
                        index_position: 1,
                        key_type: "i64",
                        limit: -1,
                        reverse: false,
                        json: true,
                        show_payer: false,
                    },
                    params
                    ),
        });
    },
    getTableByScope(params: Partial<Pick<TableRowsParams, "code" | "table" | "lower_bound" | "upper_bound" | "limit">>) {
        return FetchManager.post(providers(config.endpoints.state), {
            path: "/v1/chain/get_table_by_scope",
            data: Object.assign(
                    {
                        code: "",
                        table: "",
                        lower_bound: "",
                        upper_bound: "",
                        limit: 5,
                    },
                    params
                    ),
        });
    },
    getBalances(account_name: string) {
        return FetchManager.get(providers(config.endpoints.lightapi), {
            path: `/api/balances/${config.network}/${account_name}`,
        });
    },
    getUserCount() {
        return FetchManager.get<number>(providers(config.endpoints.lightapi), {
            path: `/api/usercount/${config.network}`,
        });
    },
    getTokenTopHolders(account: string, symbol: string) {
        return FetchManager.get(providers(config.endpoints.lightapi), {
            path: `/api/topholders/${config.network}/${encodeURIComponent(account)}/${encodeURIComponent(symbol)}/500`,
            redirect: "error",
        });
    },
    getTokenHoldersCount(account: string, symbol: string) {
        return FetchManager.get(providers(config.endpoints.lightapi), {
            path: `/api/holdercount/${config.network}/${encodeURIComponent(account)}/${encodeURIComponent(symbol)}`,
            redirect: "error",
        });
    },
    async getNfts(account_name: string) {
        const atomicassets = await BlockchainApiManager.getAtomicAssets(account_name);
        const simpleassets = await BlockchainApiManager.getSimpleAssets(account_name);
        return {
            total: (atomicassets?.data?.length ?? 0) + (simpleassets?.results ? simpleassets.extra.total : 0),
            data: [...(atomicassets?.data ?? []), ...(simpleassets?.results ?? [])],
        };
    },
    getSimpleAssets(account_name: string) {
        return FetchManager.get<{ results: unknown[]; extra: { total: number } }>(
            providers(config.endpoints.nfts.simpleassets),
            { path: `/v1/user/${account_name}/assets?page=1&limit=1000&sortField=assetId&sortOrder=asc` },
        );
    },
    getAtomicAssets(account_name: string) {
        return FetchManager.get<{ data: unknown[] }>(
            providers(config.endpoints.nfts.atomicassets),
            { path: `/atomicassets/v1/assets?owner=${account_name}&page=1&limit=1000&order=desc&sort=asset_id` },
        );
    },
    async getNft(assetType: string, assetId: string | number) {
        switch (assetType) {
            case "atomicassets":
                return (await BlockchainApiManager.getAtomicAsset(assetId)).data;
            case "simpleassets":
                return BlockchainApiManager.getSimpleAsset(assetId);
            default:
                return null;
        }
    },
    getSimpleAsset(assetId: string | number) {
        return FetchManager.get(
                providers(config.endpoints.nfts.simpleassets),
                {
                    path: `/v1/assets/${assetId}`,
                }
        );
    },
    getAtomicAsset(assetId: string | number) {
        return FetchManager.get<{ data: unknown }>(
                providers(config.endpoints.nfts.atomicassets),
                {
                    path: `/atomicassets/v1/assets/${assetId}`,
                }
        );
    },
    getAtomicAssetsCount(params: { after?: number | string | null }) {
        const queryParams = Object.assign(
                {
                    after: null
                },
                params
                );
        return FetchManager.get<AssetCount>(providers(config.endpoints.nfts.atomicassets), {
            path: `/atomicassets/v1/assets/_count?after=${queryParams.after}`,
            // Counts are aggregate queries: a first run from an old seed timestamp took 16 s
            // on a healthy provider (2026-11-24). A short timeout would only repeat the
            // expensive query on the next provider.
            timeout: COUNT_TIMEOUT_MS,
        });
    },
    getAtomicAssetsTransfersCount(params: { after?: number | string | null }) {
        const queryParams = Object.assign(
                {
                    after: null
                },
                params
                );
        return FetchManager.get<AssetCount>(providers(config.endpoints.nfts.atomicassets), {
            path: `/atomicassets/v1/transfers/_count?after=${queryParams.after}`,
            // Counts are aggregate queries: a first run from an old seed timestamp took 16 s
            // on a healthy provider (2026-11-24). A short timeout would only repeat the
            // expensive query on the next provider.
            timeout: COUNT_TIMEOUT_MS,
        });
    }
};

export default BlockchainApiManager;
