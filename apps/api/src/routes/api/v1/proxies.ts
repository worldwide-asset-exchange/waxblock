import express from 'express';

const router = express.Router();

import globals from "node-global-storage";

router.get('/proxies', async function (req, res, next) {
    try {
        const cacheData = globals.get('cacheData');
        res.send(cacheData.proxies);
    } catch (err) {
        next(err);
    }
});

export default router;
