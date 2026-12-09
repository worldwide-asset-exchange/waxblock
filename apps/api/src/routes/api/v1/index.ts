import type { FastifyPluginCallback } from "fastify";
import producers from "./producers.js";
import proxies from "./proxies.js";
import tokens from "./tokens.js";
import test from "./test.js";
import health from "./health.js";

const routes: FastifyPluginCallback = (app, _options, done) => {
  producers(app);
  proxies(app);
  tokens(app);
  test(app);
  health(app);
  done();
};

export default routes;
