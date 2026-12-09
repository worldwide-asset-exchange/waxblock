import FetchManager from "../services/fetchManager.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import logger from "../config/logger.js";
import fetch from "node-fetch";

interface MarketData {
    current_price: { usd: number };
    market_cap: { usd: number };
    fully_diluted_valuation: { usd: number };
    price_change_percentage_24h: number;
}

interface TokenMarketPrice {
    usd: number;
    usd_market_cap?: number;
    usd_24h_change?: number;
}

interface AlcorMarket {
    chain: string;
    base_token: { str: string };
    quote_token: { contract: string; symbol: { name: string; precision: number } };
    last_price: number;
    change24: number;
    volume24: number;
    quote_volume: number;
    base_volume: number;
}

interface TokenMetadata {
    chain: string;
    account: string;
    symbol: string;
    name: string;
    logo: string;
}

interface TokenSupplyRow {
    supply: string;
    max_supply: string;
}

interface TokenPair {
    id: string | null;
    exchange: string | null;
    pair_base: string | null;
    pair_quote: string | null;
    quote: {
        price: number;
        price_usd: number;
        volume_base_24hr: number;
        volume_quote_24hr: number;
        volume_base_24hr_usd: number;
    };
}

interface Token {
    chain: string | null;
    account: string | null;
    symbol: string | null;
    key: string | null;
    metadata: { name: string | null; logo: string | null };
    supply: { circulating: number; max: number; precision: number };
    marketdata: {
        price: number;
        price_usd: number;
        marketcap_usd: number;
        volume_24hr: number;
        volume_24hr_usd: number;
        change_24hr: number;
    };
    pairs: TokenPair[];
    rank?: number;
}

const getTokenPrice = async () => {
    const url = "https://api.coingecko.com/api/v3/simple/price?ids=WAX&vs_currencies=USD";
    const response = await FetchManager.get<{ wax?: TokenMarketPrice }>(url).catch(() => undefined);
    return response?.wax ? response.wax.usd : 0;
};

const getTokenMarketPrice = async () => {
    const url = "https://api.coingecko.com/api/v3/simple/price?ids=WAX&vs_currencies=USD&include_market_cap=true&include_24hr_change=true";
    const response = await FetchManager.get<{ wax?: TokenMarketPrice }>(url).catch(() => undefined);
    return response?.wax ?? null;
};

const getMarketData = async () => {
    const url = "https://api.coingecko.com/api/v3/coins/wax?tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false";
    const response = await FetchManager.get<{ market_data?: MarketData }>(url).catch(() => undefined);
    return response?.market_data ?? null;
};

const generateTokensRank = async () => {
    try {
        const marketData = await getMarketData();
        const token_usd_value = marketData ? marketData.current_price.usd : 0;

        const alcorMarketsResponse = await fetch('https://wax.alcor.exchange/api/markets');
        const alcorMarketsResults: AlcorMarket[] = await alcorMarketsResponse.json();

        const eoscafeResponse = await fetch('https://raw.githubusercontent.com/eoscafe/eos-airdrops/master/tokens.json');
        const eoscafeResults: TokenMetadata[] = await eoscafeResponse.json();

        const tokens: Token[] = [];

        const newPair: TokenPair = {
            id: null,
            exchange: null,
            pair_base: null,
            pair_quote: null,
            quote: {
                price: 0,
                price_usd: 0,
                volume_base_24hr: 0,
                volume_quote_24hr: 0,
                volume_base_24hr_usd: 0
            }
        };

        const newToken: Token = {
            chain: null,
            account: null,
            symbol: null,
            key: null,
            metadata: {
                name: null,
                logo: null
            },
            supply: {
                circulating: 0,
                max: 0,
                precision: 0
            },
            marketdata: {
                price: 0,
                price_usd: 0,
                marketcap_usd: 0,
                volume_24hr: 0,
                volume_24hr_usd: 0,
                change_24hr: 0
            },
            pairs: []
        };

        for (const alcorMarketsResult of alcorMarketsResults) {
            try {
                if (alcorMarketsResult.base_token.str != `WAX@eosio.token`) {
                    continue;
                }

                const token = structuredClone(newToken);
                token.chain = alcorMarketsResult.chain;
                token.account = alcorMarketsResult.quote_token.contract;
                token.symbol = alcorMarketsResult.quote_token.symbol.name;
                token.key = `${token.symbol}-${token.chain}-${token.account}`;
                token.supply.precision = alcorMarketsResult.quote_token.symbol.precision;
                token.metadata.name = alcorMarketsResult.quote_token.symbol.name;

                const eoscafeResult = eoscafeResults.find((eoscafeResult) => eoscafeResult.account == token.account && eoscafeResult.symbol == token.symbol && eoscafeResult.chain === token.chain);
                if (eoscafeResult) {
                    token.metadata.name = eoscafeResult.name;
                    token.metadata.logo = eoscafeResult.logo;
                }

                const stats = await BlockchainApiManager.getTableRows<TokenSupplyRow>({code: token.account, scope: token.symbol, table: 'stat'}).catch(() => undefined);
                token.supply.circulating = stats && stats.rows && stats.rows[0] && parseFloat(stats.rows[0].supply) || 0;
                token.supply.max = stats && stats.rows && stats.rows[0] && parseFloat(stats.rows[0].max_supply) || 0;

                token.marketdata.price = alcorMarketsResult.last_price;
                token.marketdata.price_usd = token.marketdata.price * token_usd_value;
                token.marketdata.marketcap_usd = token.supply.circulating * token.marketdata.price_usd;
                token.marketdata.change_24hr = alcorMarketsResult.change24;
                token.marketdata.volume_24hr = alcorMarketsResult.volume24;
                token.marketdata.volume_24hr_usd = token.marketdata.volume_24hr * token.marketdata.price_usd;

                const pair = structuredClone(newPair);
                pair.id = `${token.symbol}-${token.account}_WAX-eosio.token`;
                pair.exchange = 'Alcor';
                pair.pair_base = token.symbol;
                pair.pair_quote = 'WAX';
                pair.quote.price = alcorMarketsResult.last_price;
                pair.quote.price_usd = pair.quote.price * token_usd_value;
                pair.quote.volume_base_24hr = alcorMarketsResult.quote_volume;
                pair.quote.volume_quote_24hr = alcorMarketsResult.base_volume;
                pair.quote.volume_base_24hr_usd = pair.quote.volume_base_24hr * pair.quote.price_usd;

                token.pairs.push(pair);
                tokens.push(token);
            } catch (err) {
                logger.warn({ err }, "Skipping Alcor market after refresh error");
            }
        }

        //Add extra tokens
        for (const eoscafeResult of eoscafeResults) {
            try {
                if (eoscafeResult.chain != `wax`) {
                    continue;
                }

                const tokenExists = tokens.find((token) => token.account == eoscafeResult.account && token.symbol == eoscafeResult.symbol && token.chain == eoscafeResult.chain);
                if (tokenExists) {
                    continue;
                }


                const token = structuredClone(newToken);
                token.chain = eoscafeResult.chain;
                token.account = eoscafeResult.account;
                token.symbol = eoscafeResult.symbol;
                token.key = `${token.symbol}-${token.chain}-${token.account}`;
                if (token.key === 'WAX-wax-eosio.token') {
                    token.supply.precision = 8;
                }

                token.metadata.name = eoscafeResult.name;
                token.metadata.logo = eoscafeResult.logo;

                const stats = await BlockchainApiManager.getTableRows<TokenSupplyRow>({code: token.account, scope: token.symbol, table: 'stat'}).catch(() => undefined);
                token.supply.circulating = stats && stats.rows && stats.rows[0] && parseFloat(stats.rows[0].supply) || 0;
                token.supply.max = stats && stats.rows && stats.rows[0] && parseFloat(stats.rows[0].max_supply) || 0;

                if (token.symbol === 'WAX') {
                    token.marketdata.price = 0;
                    token.marketdata.price_usd = marketData ? marketData.current_price.usd : 0;
                    token.marketdata.marketcap_usd = marketData ? marketData.market_cap.usd : 0;
                    token.marketdata.change_24hr = marketData ? marketData.price_change_percentage_24h : 0;
                    token.marketdata.volume_24hr = 0;
                    token.marketdata.volume_24hr_usd = 0;

                }
                tokens.push(token);
            } catch (err) {
                logger.warn({ err }, "Skipping EOS Cafe token after refresh error");
            }
        }

        // Sorting logic to prioritize tokens with logos and higher market cap
        tokens.sort((a, b) => {
            // First, prioritize tokens that have a logo
            if (a.metadata.logo && !b.metadata.logo) return -1;
            if (!a.metadata.logo && b.metadata.logo) return 1;

            // If both have logos or both don't have logos, sort by marketcap_usd
            return a.marketdata.marketcap_usd < b.marketdata.marketcap_usd ? 1 : -1;
        });

        tokens.map((token, index) => {
            token.rank = index + 1;
            return token;
        })

        return tokens;
    } catch (err) {
        logger.error({ err }, "Token ranking refresh failed");
        throw err;
    }
};

export default {getTokenPrice, getTokenMarketPrice, getMarketData, generateTokensRank};
