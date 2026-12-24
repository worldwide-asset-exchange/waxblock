import WalletInput from "../../components/wallet-input";
import { useWalletForm, bytesError } from "../../use-wallet-form";
import { useContext, useState } from "react";
import { useOutletContext } from "react-router";
import { Helmet } from "react-helmet-async";
import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { numberFormat, tokenFormat } from "../../../../app/utilities/format";

const Sell = () => {
  const wallet = useContext(WalletContext);
  const { session, walletAccount } = wallet;
  const { account } = walletAccount;
  const [ramPrice] = useOutletContext<[number]>();

  const sessionActor = session?.actor?.toString() ?? "";

  const [formData, setFormData] = useState({
    bytes: "",
  });

  const { field, onSubmit } = useWalletForm(
    {
      bytes:
        bytesError(formData.bytes) ||
        (account?.ram_quota >= 0 &&
        Number(formData.bytes) > account.ram_quota - account.ram_usage
          ? "Amount exceeds available RAM."
          : undefined),
    },
    () => {
      wallet.submitTransaction({
        type: "sellram",
        actions: [
          {
            account: "eosio",
            name: "sellram",
            data: {
              account: sessionActor,
              bytes: formData.bytes,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>Sell RAM | Wallet - WAX Explorer</title>
      </Helmet>

      <form
        id="sell"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        {account?.ram_quota != null && account?.ram_usage != null ? (
          <>
            <p>
              <strong>RAM Purchased:</strong> {numberFormat(account.ram_quota)}{" "}
              bytes
            </p>
            <p>
              <strong>RAM In Use:</strong> {numberFormat(account.ram_usage)}{" "}
              bytes
            </p>
            <p>
              <strong>RAM Available:</strong>{" "}
              {numberFormat(account.ram_quota - account.ram_usage)} bytes
            </p>
            <br />
          </>
        ) : null}

        <div className="field_row1">
          <WalletInput
            {...field("bytes")}
            label="RAM to sell (bytes)"
            inputMode="numeric"
            required
            value={formData.bytes}
            onChange={(event) =>
              setFormData({ ...formData, bytes: event.target.value })
            }
          />
          <p>
            {ramPrice > 0 && Number.isFinite(ramPrice)
              ? `Estimated proceeds ≈ ${tokenFormat(Number(formData.bytes) * ramPrice)} ${config.token_symbol}`
              : "RAM price unavailable."}
          </p>
        </div>

        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.bytes) > 0
                ? `Sell ${formData.bytes} bytes of RAM`
                : `Sell RAM`
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Sell;
