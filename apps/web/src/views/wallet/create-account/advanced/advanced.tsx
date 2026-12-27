import { use, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import { tokenInputFormat } from "../../../../app/utilities/format";
import WalletInput from "../../components/wallet-input";
import {
  useWalletForm,
  accountError,
  keyError,
  resourceErrors,
  bytesError,
} from "../../use-wallet-form";

const Advanced = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const sessionActor = session?.actor?.toString() ?? "";
  const [formData, setFormData] = useState({
    new_account: "",
    owner_key: "",
    active_key: "",
    stake_net: "0.2",
    stake_cpu: "0.2",
    ram_bytes: "3000",
    transfer: false,
  });

  const { field, onSubmit } = useWalletForm(
    {
      new_account: accountError(formData.new_account),
      owner_key: keyError(formData.owner_key),
      active_key: keyError(formData.active_key),
      ...resourceErrors(formData.stake_cpu, formData.stake_net),
      bytes: bytesError(formData.ram_bytes),
    },
    () => {
      wallet.submitTransaction({
        type: "create-account-advanced",
        actions: [
          {
            account: "eosio",
            name: "newaccount",
            data: {
              creator: sessionActor,
              name: formData.new_account,
              owner: {
                accounts: [],
                keys: [{ key: formData.owner_key, weight: 1 }],
                waits: [],
                threshold: 1,
              },
              active: {
                accounts: [],
                keys: [{ key: formData.active_key, weight: 1 }],
                waits: [],
                threshold: 1,
              },
            },
          },
          {
            account: "eosio",
            name: "buyrambytes",
            data: {
              payer: sessionActor,
              receiver: formData.new_account,
              bytes: Number(formData.ram_bytes),
            },
          },
          {
            account: "eosio",
            name: "delegatebw",
            data: {
              from: sessionActor,
              receiver: formData.new_account,
              stake_cpu_quantity: `${tokenInputFormat(formData.stake_cpu)} ${
                config.token_symbol
              }`,
              stake_net_quantity: `${tokenInputFormat(formData.stake_net)} ${
                config.token_symbol
              }`,
              transfer: formData.transfer,
            },
          },
        ],
      });
    },
  );
  return (
    <>
      <Helmet>
        <title>{t("createAccount.createAccountWalletWaxExplorer")}</title>
      </Helmet>

      <form
        id="advanced"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <p>
          {t("createAccount.needPublicKeys")}{" "}
          <Link to="/wallet/utilities">
            {t("createAccount.generateAKeyPair")}
          </Link>
          .
        </p>
        <br />
        <div className="field_row1">
          <WalletInput
            {...field("new_account")}
            label={t("createAccount.newAccountName")}
            help={t("createAccount.useUpTo12CharactersFromA")}
            required
            placeholder={t("createAccount.nameOfTheNewAccount")}
            value={formData.new_account}
            onChange={(event) =>
              setFormData({
                ...formData,
                new_account: event.target.value.toLowerCase(),
              })
            }
          />
        </div>
        <div className="field_row1">
          <WalletInput
            {...field("owner_key")}
            label={t("createAccount.ownerPublicKey")}
            help={t("createAccount.enterThePublicKeyForTheOwner")}
            required
            placeholder={t("common.publicKey")}
            value={formData.owner_key}
            onChange={(event) =>
              setFormData({
                ...formData,
                owner_key: event.target.value.trim(),
              })
            }
          />
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("active_key")}
            label={t("createAccount.activePublicKey")}
            help={t("createAccount.enterThePublicKeyForTheActive")}
            required
            placeholder={t("common.publicKey")}
            value={formData.active_key}
            onChange={(event) =>
              setFormData({
                ...formData,
                active_key: event.target.value.trim(),
              })
            }
          />
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("net")}
            label={t("createAccount.netStake", { symbol: config.token_symbol })}
            help={t("createAccount.stakeForTheNetworkBandwidthTheNew")}
            inputMode="decimal"
            placeholder={t("createAccount.netAmountIn", {
              symbol: config.token_symbol,
            })}
            value={formData.stake_net}
            onChange={(event) =>
              setFormData({
                ...formData,
                stake_net: event.target.value,
              })
            }
          />
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("cpu")}
            label={t("createAccount.cpuStake", { symbol: config.token_symbol })}
            help={t("createAccount.stakeForTheProcessingTimeTheNew")}
            inputMode="decimal"
            placeholder={t("createAccount.cpuAmountIn", {
              symbol: config.token_symbol,
            })}
            value={formData.stake_cpu}
            onChange={(event) =>
              setFormData({
                ...formData,
                stake_cpu: event.target.value,
              })
            }
          />
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("bytes")}
            label={t("createAccount.ramToBuyBytes")}
            help={t("createAccount.enterTheAmountOfStorageToBuy")}
            inputMode="numeric"
            required
            placeholder={t("createAccount.ramAmountInBytes")}
            value={formData.ram_bytes}
            onChange={(event) =>
              setFormData({
                ...formData,
                ram_bytes: event.target.value,
              })
            }
          />
        </div>

        <div className="field_row1">
          <div className="wallet-ownership">
            <input
              type="checkbox"
              name="transfer"
              id="transfer-stake"

              checked={formData.transfer}
              onChange={() =>
                setFormData({ ...formData, transfer: !formData.transfer })
              }
            />
            <label htmlFor="transfer-stake" style={{ cursor: "pointer" }}>
              {t("createAccount.transferOwnershipOfThisStakeToThe")}
            </label>
          </div>
        </div>

        <div className="field_row1">
          <input type="submit" value={t("createAccount.createAccount")} />
        </div>
      </form>
    </>
  );
};

export default Advanced;
