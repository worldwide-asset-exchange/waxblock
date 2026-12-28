import { useState, use } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import { tokenInputFormat } from "../../../app/utilities/format";
import WalletInput from "../components/wallet-input";
import { useWalletForm, amountError } from "../use-wallet-form";

const Bidnames = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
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
        : t("wallet.nameRules"),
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
        <title>{t("wallet.nameBidsWalletWaxExplorer")}</title>
      </Helmet>

      <div className="form_box active">
        <h1 className="page-heading">{t("common.nameBids")}</h1>
        <form noValidate onSubmit={onSubmit}>
          <div className="field_row1">
            <WalletInput
              {...field("newname")}
              label={t("wallet.nameToBidOn")}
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
              label={t("wallet.bidAmount", { symbol: config.token_symbol })}
              inputMode="decimal"
              required
              value={formData.bid}
              onChange={(event) =>
                setFormData({ ...formData, bid: event.target.value })
              }
            />
          </div>
          <div className="field_row1">
            <input type="submit" value={t("wallet.bid")} />
          </div>
        </form>
      </div>
    </>
  );
};

export default Bidnames;
