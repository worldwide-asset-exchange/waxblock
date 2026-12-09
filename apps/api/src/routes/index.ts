import express = require('express');
import api = require('./api');

const router = express.Router();

router.use('/api',api);

export = router;