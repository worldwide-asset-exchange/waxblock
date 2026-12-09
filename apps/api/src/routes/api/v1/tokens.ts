import express from 'express';
import type { RequestHandler } from 'express';
const router = express.Router();
import BlockchainApiManager from "../../../services/blockchainApiManager.js";
import logger from "../../../config/logger.js";
import globals from "node-global-storage";

// Antelope names use four bits for the optional 13th character.
const holderTokenKey = /^([A-Z]{1,7})-[a-z0-9]+-((?!\.+$)[a-z1-5.]{1,12}[a-j1-5.]?)$/;

const validateHolderTokenKey: RequestHandler<{ key?: string }> = (req, res, next) => {
    const token = holderTokenKey.exec(req.params.key ?? "");
    if (!token) {
        return res.status(400).json({ message: "Invalid token key" });
    }

    const [, symbol, account] = token;
    res.locals.holderToken = { symbol, account };
    next();
};

router.get('/tokens', async function (req, res, next) {
    try {
        const cacheData = globals.get('cacheData');
        res.send(cacheData.tokens);
    } catch (err) {
        next(err);
    }
});

router.get('/tokens/stats', async function (req, res, next) {
    try {
        const cacheData = globals.get('cacheData');
        const marketData = cacheData.statistics.market_data;
        const tokens = cacheData.tokens;

        const stats = {
            token_price_usd: marketData ? marketData.current_price.usd : 0,
            market_cap_usd: marketData ? marketData.market_cap.usd : 0,
            tokens_market_cap_usd: 0,
            token_tokens_market_cap_usd: 0
        };

        stats.tokens_market_cap_usd = tokens.reduce(function (totalMarketCap, token) {
            return totalMarketCap + token.marketdata.marketcap_usd;
        }, 0);

        stats.token_tokens_market_cap_usd = stats.market_cap_usd + stats.tokens_market_cap_usd;

        res.send(stats);
    } catch (err) {
        next(err);
    }
});

router.get('/tokens/topHolders/:key?', validateHolderTokenKey, async function (req, res) {
    const { account, symbol } = res.locals.holderToken;
    try {
        const topHolders = await BlockchainApiManager.getTokenTopHolders(account, symbol);
        res.json(topHolders);
    } catch (err) {
        logger.warn({ err }, "Failed to load top holders");
        res.status(500).json([]);
    }
});

router.get('/tokens/holdersCount/:key?', validateHolderTokenKey, async function (req, res) {
    const { account, symbol } = res.locals.holderToken;
    try {
        const holdersCount = await BlockchainApiManager.getTokenHoldersCount(account, symbol);
        res.json(holdersCount);
    } catch {
        res.status(500).json(0);
    }
});

router.get('/tokens/:key?', async function (req, res, next) {
    try {
        const key = req.params.key ? req.params.key : null;
        const cacheData = globals.get('cacheData');
        const token = cacheData.tokens.find((token) => token.key == key);
        res.send(token);
    } catch (err) {
        next(err);
    }
});

export default router;
