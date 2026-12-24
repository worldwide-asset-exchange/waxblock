import { use, useEffect, useRef } from "react";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import type { WalletTransaction } from "../../../app/types/blockchain";
import type { BuiltAuthority } from "../../../app/utilities/authority";

type Props = { transaction: WalletTransaction; cancel: () => void };

export default function PermissionReview({ transaction, cancel }: Props) {
  const { session, submitTransaction, transactionPending, multisig } =
    use(WalletContext);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    element.showModal();
    return () => element.close();
  }, []);

  const changesOwner = transaction.actions.some(
    (action) => action.data.permission === "owner",
  );
  const defaultPermission = changesOwner
    ? "owner"
    : session.permission?.toString();
  return (
    <dialog
      ref={dialogRef}
      className="permission-review"
      aria-labelledby="review-title"
      onCancel={cancel}
    >
      <h2 id="review-title">Review permission changes</h2>
      <p>
        WAX {config.network_type} · {session.actor.toString()}
      </p>
      {transaction.actions.map(({ name, data, authorization }) => {
        const auth = data.auth as BuiltAuthority | undefined;
        const signer = authorization?.[0];
        return (
          <section
            key={JSON.stringify([name, data.permission, data.code, data.type])}
          >
            {name === "updateauth" && auth && (
              <>
                <strong>Set {String(data.permission)} permission</strong>
                <p>
                  Parent: {String(data.parent || "None")} · Threshold:{" "}
                  {auth.threshold}
                </p>
                {auth.keys.map(({ key, weight }) => (
                  <p key={key}>
                    Key (weight {weight}) <code>{key}</code>
                  </p>
                ))}
                {auth.accounts.map(({ permission, weight }) => (
                  <p key={permission.actor + "@" + permission.permission}>
                    Account (weight {weight}) {permission.actor}@
                    {permission.permission}
                  </p>
                ))}
                {auth.waits.map(({ wait_sec, weight }) => (
                  <p key={wait_sec}>
                    Wait (weight {weight}) {wait_sec} seconds
                  </p>
                ))}
                <p>
                  This replaces all existing keys, accounts and waits for this
                  permission. Losing access can lock you out.
                </p>
              </>
            )}
            {name === "deleteauth" && (
              <strong>
                Delete {String(data.permission)} permission and remove its
                access
              </strong>
            )}
            {(name === "linkauth" || name === "unlinkauth") && (
              <strong>
                {name === "linkauth"
                  ? `Require ${String(data.requirement)} for`
                  : "Remove the permission link for"}{" "}
                {String(data.code)} ·{" "}
                {data.type === "*" ? "All actions" : String(data.type)}
              </strong>
            )}
            {!multisig?.mode && (
              <p>
                Authorized by {signer?.actor ?? session.actor.toString()}@
                {signer?.permission ?? defaultPermission}
              </p>
            )}
          </section>
        );
      })}
      <div>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button
          type="button"
          disabled={transactionPending}
          onClick={() => {
            dialogRef.current.close();
            cancel();
            submitTransaction(transaction);
          }}
        >
          {multisig?.mode ? "Continue to MSIG" : "Confirm in wallet"}
        </button>
      </div>
    </dialog>
  );
}
