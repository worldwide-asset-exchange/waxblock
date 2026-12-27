import { use, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useOutletContext } from "react-router";

import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import { numberFormat, tokenFormat } from "../../../../app/utilities/format";
import WalletInput from "../../components/wallet-input";
import { useWalletForm, bytesError } from "../../use-wallet-form";

const Sell = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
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
          ? t("ram.amountExceedsAvailableRam")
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
        <title>{t("ram.sellRamWalletWaxExplorer")}</title>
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
              <strong>{t("ram.ramPurchased")}</strong>{" "}
              {numberFormat(account.ram_quota)} {t("ram.byteUnit")}
            </p>
            <p>
              <strong>{t("ram.ramInUse")}</strong>{" "}
              {numberFormat(account.ram_usage)} {t("ram.byteUnit")}
            </p>
            <p>
              <strong>{t("ram.ramAvailable")}</strong>{" "}
              {numberFormat(account.ram_quota - account.ram_usage)}{" "}
              {t("ram.byteUnit")}
            </p>
            <br />
          </>
        ) : null}

        <div className="field_row1">
          <WalletInput
            {...field("bytes")}
            label={t("ram.ramToSellBytes")}
            inputMode="numeric"
            required
            value={formData.bytes}
            onChange={(event) =>
              setFormData({ ...formData, bytes: event.target.value })
            }
          />
          <p>
            {ramPrice > 0 && Number.isFinite(ramPrice)
              ? t("ram.estimatedProceeds", {
                  amount: tokenFormat(Number(formData.bytes) * ramPrice),
                  symbol: config.token_symbol,
                })
              : t("ram.ramPriceUnavailable")}
          </p>
        </div>

        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.bytes) > 0
                ? t("ram.sellBytesOfRam", { bytes: formData.bytes })
                : t("ram.sellRam")
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Sell;
