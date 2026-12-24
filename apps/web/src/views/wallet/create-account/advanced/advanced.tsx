import WalletInput from "../../components/wallet-input";
import {
  useWalletForm,
  accountError,
  keyError,
  resourceErrors,
  bytesError,
} from "../../use-wallet-form";
import { useContext, useState } from "react";
import { Helmet } from "react-helmet-async";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { Link } from "react-router";
import { tokenInputFormat } from "../../../../app/utilities/format";
import config from "../../../../app/config";

const Advanced = () => {
  const wallet = useContext(WalletContext);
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
        <title>Create Account | Wallet - WAX Explorer</title>
      </Helmet>

      <form
        id="advanced"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <p>
          Need public keys?{" "}
          <Link to="/wallet/utilities">Generate a key pair</Link>.
        </p>
        <br />
        <div className="field_row1">
          <WalletInput
            {...field("new_account")}
            label="New account name"
            help="Use up to 12 characters from a–z, 1–5 and dots. End with a letter or number."
            required
            placeholder="Name of the new account"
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
            label="Owner public key"
            help="Enter the public key for the owner permission. Keep the private key secret."
            required
            placeholder="Public key"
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
            label="Active public key"
            help="Enter the public key for the active permission. Keep the private key secret."
            required
            placeholder="Public key"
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
            label={`NET stake (${config.token_symbol})`}
            help="Stake for the network bandwidth the new account needs to send transactions."
            inputMode="decimal"
            placeholder={`NET amount in ${config.token_symbol}`}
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
            label={`CPU stake (${config.token_symbol})`}
            help="Stake for the processing time the new account needs to run transactions."
            inputMode="decimal"
            placeholder={`CPU amount in ${config.token_symbol}`}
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
            label="RAM to buy (bytes)"
            help="Enter the amount of storage to buy for the new account in whole bytes."
            inputMode="numeric"
            required
            placeholder="RAM amount in Bytes"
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
              Transfer ownership of this stake to the new account
            </label>
          </div>
        </div>

        <div className="field_row1">
          <input type="submit" value="Create Account" />
        </div>
      </form>
    </>
  );
};

export default Advanced;
