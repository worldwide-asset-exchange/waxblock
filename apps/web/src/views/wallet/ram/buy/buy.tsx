import WalletInput from "../../components/wallet-input";
import {
  useWalletForm,
  accountError,
  amountError,
  bytesError,
} from "../../use-wallet-form";
import { useContext, useState } from "react";
import { useOutletContext } from "react-router";
import { Helmet } from "react-helmet-async";
import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import {
  numberFormat,
  tokenFormat,
  tokenInputFormat,
} from "../../../../app/utilities/format";

const Buy = () => {
  const wallet = useContext(WalletContext);
  const { session } = wallet;
  const [ramPrice] = useOutletContext<[number]>();

  const sessionActor = session?.actor?.toString() ?? "";

  const [formData, setFormData] = useState({
    receiver: sessionActor,
    quantity: "",
    mode: "token", //token,bytes
  });

  const quantity = Number(formData.quantity);
  const estimate =
    formData.mode === "token"
      ? `${numberFormat(Math.round(quantity / ramPrice))} bytes`
      : `${tokenFormat(quantity * ramPrice)} ${config.token_symbol}`;

  const { field, onSubmit } = useWalletForm(
    {
      receiver: accountError(formData.receiver),
      quantity:
        formData.mode === "token"
          ? amountError(formData.quantity)
          : bytesError(formData.quantity),
    },
    () => {
      const token = formData.mode === "token";
      wallet.submitTransaction({
        type: "buyram",
        actions: [
          {
            account: "eosio",
            name: token ? "buyram" : "buyrambytes",
            data: {
              payer: sessionActor,
              receiver: formData.receiver,
              ...(token
                ? {
                    quant: `${tokenInputFormat(formData.quantity)} ${config.token_symbol}`,
                  }
                : { bytes: quantity }),
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>Buy RAM | Wallet - WAX Explorer</title>
      </Helmet>

      <form
        id="buy"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <div className="field_row1">
          <WalletInput
            {...field("receiver")}
            label="RAM receiver"
            required
            value={formData.receiver}
            onChange={(event) =>
              setFormData({
                ...formData,
                receiver: event.target.value.toLowerCase(),
              })
            }
          />
        </div>

        <div className="field_row1">
          <p>Buy RAM in</p>
          <span className="radiobox">
            <input
              type="radio"
              name="mode"
              id="mode_token"
              style={{ marginTop: "-10px" }}
              value="token"
              checked={formData.mode === "token"}
              onChange={() => setFormData({ ...formData, mode: "token" })}
            />
            &nbsp;<label htmlFor="mode_token">{config.token_symbol}</label>
          </span>
          &nbsp;&nbsp;
          <span className="radiobox">
            <input
              type="radio"
              name="mode"
              id="mode_bytes"
              style={{ marginTop: "-10px" }}
              value="bytes"
              checked={formData.mode === "bytes"}
              onChange={() => setFormData({ ...formData, mode: "bytes" })}
            />
            &nbsp;<label htmlFor="mode_bytes">Bytes</label>
          </span>
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("quantity")}
            label={`RAM to buy (${formData.mode === "token" ? config.token_symbol : "bytes"})`}
            inputMode={formData.mode === "token" ? "decimal" : "numeric"}
            required
            value={formData.quantity}
            onChange={(event) =>
              setFormData({ ...formData, quantity: event.target.value })
            }
          />
          <p>
            {ramPrice > 0 &&
            Number.isFinite(ramPrice) &&
            Number.isFinite(quantity)
              ? `≈ ${estimate}`
              : "RAM price unavailable."}
          </p>
        </div>

        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.quantity) > 0
                ? `Buy ${
                    formData.mode === "token"
                      ? `${formData.quantity} ${config.token_symbol}`
                      : `${formData.quantity} Bytes`
                  } of RAM`
                : `Buy RAM`
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Buy;
