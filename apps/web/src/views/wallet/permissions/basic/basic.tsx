import { useContext, useState } from "react";
import { Helmet } from "react-helmet-async";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import type { WalletTransaction } from "../../../../app/types/blockchain";
import WalletInput from "../../components/wallet-input";
import { keyError, useWalletForm } from "../../use-wallet-form";
import PermissionReview from "../permission-review";

const Basic = () => {
  const { session } = useContext(WalletContext);
  const [keys, setKeys] = useState({ active: "", owner: "" });
  const [review, setReview] = useState<WalletTransaction | null>(null);
  const { field, onSubmit } = useWalletForm(
    {
      active: keys.active
        ? keyError(keys.active)
        : !keys.owner
          ? "Enter at least one public key."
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
        <title>Basic Permissions | Wallet - WAX Explorer</title>
      </Helmet>
      <form
        id="simple"
        className="forms_type active"
        onSubmit={onSubmit}
        noValidate
      >
        <h2>Replace public keys</h2>
        <p>Leave a field blank to keep that permission unchanged.</p>
        {(["active", "owner"] as const).map((permission) => (
          <div className="field_row1" key={permission}>
            <WalletInput
              {...field(permission)}
              label={`New ${permission} public key`}
              value={keys[permission]}
              autoComplete="off"
              onChange={(event) =>
                setKeys({ ...keys, [permission]: event.target.value.trim() })
              }
            />
          </div>
        ))}
        <div className="field_row1">
          <input type="submit" value="Review key changes" />
        </div>
      </form>
      {review && (
        <PermissionReview transaction={review} cancel={() => setReview(null)} />
      )}
    </>
  );
};

export default Basic;
