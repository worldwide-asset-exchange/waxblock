import WalletInput from "../components/wallet-input";
import { useWalletForm, amountError } from "../use-wallet-form";
import { useState, useContext } from "react";
import { Helmet } from "react-helmet-async";
import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { tokenInputFormat } from "../../../app/utilities/format";

const Bidnames = () => {
  const wallet = useContext(WalletContext);
  const { session } = wallet;
  const sessionActor = session?.actor?.toString() ?? "";
  const [formData, setFormData] = useState({
    newname: "",
    bid: "",
  });

  const { field, onSubmit } = useWalletForm(
    {
      newname: /^[a-z1-5]{1,11}$/.test(formData.newname)
        ? undefined
        : "Enter a name with 1–11 letters (a–z) or digits (1–5).",
      bid: amountError(formData.bid),
    },
    () => {
      wallet.submitTransaction({
        type: "bidname",
        account: { account: null, permission: "active" },
        actions: [
          {
            account: "eosio",
            name: "bidname",
            data: {
              bidder: sessionActor,
              newname: formData.newname,
              bid: `${tokenInputFormat(formData.bid)} ${config.token_symbol}`,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>Name Bids | Wallet - WAX Explorer</title>
      </Helmet>

      <div className="form_box active">
        <h2>Name Bids</h2>
        <form noValidate onSubmit={onSubmit}>
          <div className="field_row1">
            <WalletInput
              {...field("newname")}
              label="Name to bid on"
              required
              value={formData.newname}
              onChange={(event) =>
                setFormData({ ...formData, newname: event.target.value })
              }
            />
          </div>
          <div className="field_row1">
            <WalletInput
              {...field("bid")}
              label={`Bid amount (${config.token_symbol})`}
              inputMode="decimal"
              required
              value={formData.bid}
              onChange={(event) =>
                setFormData({ ...formData, bid: event.target.value })
              }
            />
          </div>
          <div className="field_row1">
            <input type="submit" value="Bid" />
          </div>
        </form>
      </div>
    </>
  );
};

export default Bidnames;
