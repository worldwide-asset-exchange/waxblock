import express = require('express');
import producers = require('./producers');
import proxies = require('./proxies');
import tokens = require('./tokens');
import test = require('./test');
import health = require('./health');

const router = express.Router();

router.use(producers);
router.use(proxies);
router.use(tokens);
router.use(test);
router.use(health);


export = router;
