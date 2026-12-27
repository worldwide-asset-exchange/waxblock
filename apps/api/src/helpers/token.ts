import { logger } from "../server.js";
import BlockchainApiManager from "../services/blockchainApiManager.js";
import FetchManager from "../services/fetchManager.js";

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
  quote_token: {
    contract: string;
    symbol: { name: string; precision: number };
  };
  last_price: number;
  change24: number;
  volume24: number;
  target_volume?: number;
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

interface Token {
  chain: string;
  account: string;
  symbol: string;
  key: string;
  metadata: { name: string; logo: string | null };
  supply: {
    circulating: number | null;
    max: number | null;
    precision: number | null;
  };
  marketdata: {
    price: number | null;
    price_usd: number | null;
    marketcap_usd: number | null;
    volume_24hr: number | null;
    volume_24hr_usd: number | null;
    change_24hr: number | null;
  };
  pairs: {
    id: string;
    exchange: string;
    pair_base: string;
    pair_quote: string;
    quote: {
      price: number | null;
      price_usd: number | null;
      volume_base_24hr: number | null;
      volume_quote_24hr: number | null;
      volume_base_24hr_usd: number | null;
    };
  }[];
  rank?: number;
}

function nonnegative(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function usdValue(amount: number | null, price: number | null) {
  return amount === null || price === null ? null : nonnegative(amount * price);
}

async function getSupply(
  account: string,
  symbol: string,
  precision: number | null,
) {
  const stats = await BlockchainApiManager.getTableRows<TokenSupplyRow>({
    code: account,
    scope: symbol,
    table: "stat",
  }).catch(() => undefined);
  const row = stats?.rows?.[0];
  const issued = row?.supply?.split(" ")[0];
  return {
    circulating: nonnegative(Number(issued)),
    max: nonnegative(Number(row?.max_supply?.split(" ")[0])),
    precision: issued ? (issued.split(".")[1]?.length ?? 0) : precision,
  };
}

const getTokenPrice = async () => {
  const url =
    "https://api.coingecko.com/api/v3/simple/price?ids=WAX&vs_currencies=USD";
  const response = await FetchManager.get<{ wax?: TokenMarketPrice }>(
    url,
  ).catch(() => undefined);
  return response?.wax ? response.wax.usd : 0;
};

const getTokenMarketPrice = async () => {
  const url =
    "https://api.coingecko.com/api/v3/simple/price?ids=WAX&vs_currencies=USD&include_market_cap=true&include_24hr_change=true";
  const response = await FetchManager.get<{ wax?: TokenMarketPrice }>(
    url,
  ).catch(() => undefined);
  return response?.wax ?? null;
};

const getMarketData = async () => {
  const url =
    "https://api.coingecko.com/api/v3/coins/wax?tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false";
  const response = await FetchManager.get<{ market_data?: MarketData }>(
    url,
  ).catch(() => undefined);
  return response?.market_data ?? null;
};

function tokenStats(tokens: Token[], marketData: MarketData | null) {
  const waxCap = marketData?.market_cap?.usd ?? 0;
  const otherCap = tokens.reduce((total, token) => {
    if (token.key === "WAX-wax-eosio.token") return total;
    return total + (nonnegative(token.marketdata?.marketcap_usd) ?? 0);
  }, 0);
  return {
    token_price_usd: marketData?.current_price?.usd ?? 0,
    market_cap_usd: waxCap,
    tokens_market_cap_usd: otherCap,
    token_tokens_market_cap_usd: waxCap + otherCap,
  };
}

const generateTokensRank = async () => {
  try {
    const marketData = await getMarketData();
    const waxUsd = nonnegative(marketData?.current_price?.usd) || null;
    const [markets, metadata] = await Promise.all([
      FetchManager.get<AlcorMarket[]>("https://wax.alcor.exchange/api/markets"),
      FetchManager.get<TokenMetadata[]>(
        "https://raw.githubusercontent.com/eoscafe/eos-airdrops/master/tokens.json",
      ),
    ]);
    const tokens: Token[] = [];
    const listings = new Map(
      metadata
        .filter((entry) => entry.chain === "wax")
        .map((entry) => [`${entry.symbol}-wax-${entry.account}`, entry]),
    );

    for (const market of markets) {
      try {
        if (
          market.chain !== "wax" ||
          market.base_token.str !== "WAX@eosio.token"
        )
          continue;
        const account = market.quote_token.contract;
        const symbol = market.quote_token.symbol.name;
        const key = `${symbol}-wax-${account}`;
        const entry = listings.get(key);
        const supply = await getSupply(
          account,
          symbol,
          market.quote_token.symbol.precision,
        );
        const price = nonnegative(market.last_price) || null;
        const priceUsd = usdValue(price, waxUsd);
        // Alcor tickers are TOKEN_WAX. volume24 is in WAX, not token units.
        const volume = nonnegative(market.base_volume);
        const waxVolume = nonnegative(market.target_volume ?? market.volume24);
        const volumeUsd = usdValue(waxVolume, waxUsd);
        tokens.push({
          chain: market.chain,
          account,
          symbol,
          key,
          supply,
          metadata: { name: entry?.name ?? symbol, logo: entry?.logo ?? null },
          marketdata: {
            price,
            price_usd: priceUsd,
            marketcap_usd: usdValue(supply.circulating, priceUsd),
            change_24hr:
              price !== null && Number.isFinite(market.change24)
                ? market.change24
                : null,
            volume_24hr: volume,
            volume_24hr_usd: volumeUsd,
          },
          pairs: [
            {
              id: `${symbol}-${account}_WAX-eosio.token`,
              exchange: "Alcor",
              pair_base: symbol,
              pair_quote: "WAX",
              quote: {
                price,
                price_usd: priceUsd,
                volume_base_24hr: volume,
                volume_quote_24hr: waxVolume,
                volume_base_24hr_usd: volumeUsd,
              },
            },
          ],
        });
        listings.delete(key);
      } catch (err) {
        logger.warn({ err }, "Skipping Alcor market after refresh error");
      }
    }

    for (const [key, { chain, account, symbol, name, logo }] of listings) {
      const system = key === "WAX-wax-eosio.token";
      const supply = await getSupply(account, symbol, system ? 8 : null);
      tokens.push({
        chain,
        account,
        symbol,
        key,
        supply,
        metadata: { name, logo },
        marketdata: {
          price: null,
          price_usd: system ? waxUsd : null,
          marketcap_usd: system
            ? nonnegative(marketData?.market_cap?.usd) || null
            : null,
          change_24hr: system
            ? (marketData?.price_change_percentage_24h ?? null)
            : null,
          volume_24hr: null,
          volume_24hr_usd: null,
        },
        pairs: [],
      });
    }

    tokens.sort(
      (a, b) =>
        (b.marketdata.marketcap_usd ?? -1) -
          (a.marketdata.marketcap_usd ?? -1) || a.key.localeCompare(b.key),
    );
    tokens.forEach((token, index) => {
      token.rank = index + 1;
    });

    return tokens;
  } catch (err) {
    logger.error({ err }, "Token ranking refresh failed");
    throw err;
  }
};

export default {
  getTokenPrice,
  getTokenMarketPrice,
  getMarketData,
  generateTokensRank,
  tokenStats,
};
