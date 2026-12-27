import account from "./account.json";
import block from "./block.json";
import blockchain from "./blockchain.json";
import chain from "./chain.json";
import createAccount from "./createAccount.json";
import features from "./features.json";
import health from "./health.json";
import { messages as initial } from "./initial";
import key from "./key.json";
import msig from "./msig.json";
import nft from "./nft.json";
import permissions from "./permissions.json";
import powerup from "./powerup.json";
import protocol from "./protocol.json";
import ram from "./ram.json";
import resources from "./resources.json";
import settings from "./settings.json";
import transaction from "./transaction.json";
import transactions from "./transactions.json";
import transfer from "./transfer.json";
import utilities from "./utilities.json";
import vote from "./vote.json";

export { dateLocale } from "./initial";
export const messages = {
  ...initial,
  account,
  block,
  blockchain,
  chain,
  createAccount,
  features,
  health,
  key,
  msig,
  nft,
  permissions,
  powerup,
  protocol,
  ram,
  resources,
  settings,
  transaction,
  transactions,
  transfer,
  utilities,
  vote,
};
