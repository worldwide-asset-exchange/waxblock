import { use, useState } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import type { WalletTransaction } from "../../../../app/types/blockchain";
import WalletInput from "../../components/wallet-input";
import { keyError, useWalletForm } from "../../use-wallet-form";
import PermissionReview from "../permission-review";

const Basic = () => {
  const { t } = useTranslation();

  const { session } = use(WalletContext);
  const [keys, setKeys] = useState({ active: "", owner: "" });
  const [review, setReview] = useState<WalletTransaction | null>(null);
  const { field, onSubmit } = useWalletForm(
    {
      active: keys.active
        ? keyError(keys.active)
        : !keys.owner
          ? t("permissions.enterAtLeastOnePublicKey")
          : undefined,
      owner: keys.owner ? keyError(keys.owner) : undefined,
    },
    () => {
      setReview({
        type: "updateauth",
        actions: Object.entries(keys)
          .filter(([, key]) => key)
          .map(([permission, key]) => ({
            account: "eosio",
            name: "updateauth",
            data: {
              account: session.actor.toString(),
              permission,
              parent: permission === "active" ? "owner" : "",
              auth: {
                threshold: 1,
                keys: [{ key: key.trim(), weight: 1 }],
                accounts: [],
                waits: [],
              },
            },
          })),
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>{t("permissions.basicPermissionsWalletWaxExplorer")}</title>
      </Helmet>
      <form
        id="simple"
        className="forms_type active"
        onSubmit={onSubmit}
        noValidate
      >
        <h2>{t("permissions.replacePublicKeys")}</h2>
        <p>{t("permissions.keepPermissionHint")}</p>
        {(["active", "owner"] as const).map((permission) => (
          <div className="field_row1" key={permission}>
            <WalletInput
              {...field(permission)}
              label={t("permissions.newPublicKey", { permission })}
              value={keys[permission]}
              autoComplete="off"
              onChange={(event) =>
                setKeys({ ...keys, [permission]: event.target.value.trim() })
              }
            />
          </div>
        ))}
        <div className="field_row1">
          <input type="submit" value={t("permissions.reviewKeyChanges")} />
        </div>
      </form>
      {review && (
        <PermissionReview transaction={review} cancel={() => setReview(null)} />
      )}
    </>
  );
};

export default Basic;
