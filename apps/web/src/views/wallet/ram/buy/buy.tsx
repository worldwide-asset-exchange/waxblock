import { use, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useOutletContext } from "react-router";

import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import {
  numberFormat,
  tokenFormat,
  tokenInputFormat,
} from "../../../../app/utilities/format";
import WalletInput from "../../components/wallet-input";
import {
  useWalletForm,
  accountError,
  amountError,
  bytesError,
} from "../../use-wallet-form";

const Buy = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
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
      ? t("ram.bytes", { bytes: numberFormat(Math.round(quantity / ramPrice)) })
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
        <title>{t("ram.buyRamWalletWaxExplorer")}</title>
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
            label={t("ram.ramReceiver")}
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
          <p>{t("ram.buyRamIn")}</p>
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
            &nbsp;<label htmlFor="mode_bytes">{t("common.bytes")}</label>
          </span>
        </div>

        <div className="field_row1">
          <WalletInput
            {...field("quantity")}
            label={t("ram.ramToBuy", {
              unit:
                formData.mode === "token"
                  ? config.token_symbol
                  : t("ram.byteUnit"),
            })}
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
              : t("ram.ramPriceUnavailable")}
          </p>
        </div>

        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.quantity) > 0
                ? t("ram.buyOfRam", {
                    amount:
                      formData.mode === "token"
                        ? `${formData.quantity} ${config.token_symbol}`
                        : `${formData.quantity} ${t("common.bytes")}`,
                  })
                : t("ram.buyRam")
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Buy;
