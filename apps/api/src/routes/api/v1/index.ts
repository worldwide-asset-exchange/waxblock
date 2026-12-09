import express from 'express';
import producers from './producers';
import proxies from './proxies';
import tokens from './tokens';
import test from './test';
import health from './health';

const router = express.Router();

router.use(producers);
router.use(proxies);
router.use(tokens);
router.use(test);
router.use(health);


export default router;
