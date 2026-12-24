import WalletInput from "../../components/wallet-input";
import { useWalletForm } from "../../use-wallet-form";
import { useState, useContext } from "react";
import { Helmet } from "react-helmet-async";
import { WalletContext } from "../../../../app/contexts/wallet-context";

const CancelDeferred = () => {
  const wallet = useContext(WalletContext);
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
        : "Enter a 64-character hexadecimal transaction ID.",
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
        <title>Cancel Deferred | Wallet - WAX Explorer</title>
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
            label="Deferred transaction ID"
            help="Enter the 64-character ID of the deferred transaction you want to cancel."
            required
            placeholder="Transaction ID"
            onChange={(event) =>
              setFormData({ ...formData, trx_id: event.target.value })
            }
          />
        </div>
        <div className="field_row1">
          <input type="submit" value="Cancel transaction" />
        </div>
      </form>
    </>
  );
};

export default CancelDeferred;
