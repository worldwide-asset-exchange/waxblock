import analytics from "./analytics.json";
import calculator from "./calculator.json";
import common from "./common.json";
import home from "./home.json";
import namebids from "./namebids.json";
import navigation from "./navigation.json";
import portfolio from "./portfolio.json";
import tokens from "./tokens.json";
import wallet from "./wallet.json";

export { enUS as dateLocale } from "date-fns/locale/en-US";
// Include the shared layout, wallet alerts and all homepage tabs and charts.
// Other features load with the first lazy page.
export const messages = {
  analytics,
  calculator,
  common,
  home,
  namebids,
  navigation,
  portfolio,
  tokens,
  wallet,
};
