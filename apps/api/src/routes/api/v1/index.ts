import express from 'express';
import producers from './producers.js';
import proxies from './proxies.js';
import tokens from './tokens.js';
import test from './test.js';
import health from './health.js';

const router = express.Router();

router.use(producers);
router.use(proxies);
router.use(tokens);
router.use(test);
router.use(health);


export default router;
