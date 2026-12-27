import { useState, use } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import WalletInput from "../../components/wallet-input";
import { useWalletForm } from "../../use-wallet-form";

const CancelDeferred = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;

  const sessionActor = session?.actor?.toString() ?? "";
  const sessionPermission = session?.permission?.toString() ?? "";

  const [formData, setFormData] = useState({
    trx_id: "",
  });

  const { field, onSubmit } = useWalletForm(
    {
      trx: /^[0-9a-f]{64}$/i.test(formData.trx_id)
        ? undefined
        : t("utilities.enterA64CharacterHexadecimalTransactionId"),
    },
    () => {
      wallet.submitTransaction({
        type: "canceldelay",
        actions: [
          {
            account: "eosio",
            name: "canceldelay",
            data: {
              canceling_auth: {
                actor: sessionActor,
                permission: sessionPermission,
              },
              trx_id: formData.trx_id,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>{t("utilities.cancelDeferredWalletWaxExplorer")}</title>
      </Helmet>

      <form
        id="cancel-deferred"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <div className="field_row1">
          <WalletInput
            {...field("trx")}
            label={t("utilities.deferredTransactionId")}
            help={t("utilities.transactionHelp")}
            required
            placeholder={t("utilities.transactionId")}
            onChange={(event) =>
              setFormData({ ...formData, trx_id: event.target.value })
            }
          />
        </div>
        <div className="field_row1">
          <input type="submit" value={t("utilities.cancelTransaction")} />
        </div>
      </form>
    </>
  );
};

export default CancelDeferred;
