import { use, useEffect, useRef } from "react";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import type { WalletTransaction } from "../../../app/types/blockchain";
import type { BuiltAuthority } from "../../../app/utilities/authority";

type Props = { transaction: WalletTransaction; cancel: () => void };

export default function PermissionReview({ transaction, cancel }: Props) {
  const { t } = useTranslation();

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
      <h2 id="review-title">{t("permissions.reviewPermissionChanges")}</h2>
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
                <strong>
                  {t("permissions.setPermission", {
                    permission: String(data.permission),
                  })}
                </strong>
                <p>
                  {t("permissions.parentThreshold", {
                    parent: String(data.parent || t("common.none")),
                    threshold: auth.threshold,
                  })}
                </p>
                {auth.keys.map(({ key, weight }) => (
                  <p key={key}>
                    {t("permissions.keyWeight", { weight })} <code>{key}</code>
                  </p>
                ))}
                {auth.accounts.map(({ permission, weight }) => (
                  <p key={permission.actor + "@" + permission.permission}>
                    {t("permissions.accountWeight", { weight })}{" "}
                    {permission.actor}@{permission.permission}
                  </p>
                ))}
                {auth.waits.map(({ wait_sec, weight }) => (
                  <p key={wait_sec}>
                    {t("permissions.waitWeight", { weight, count: wait_sec })}
                  </p>
                ))}
                <p>{t("permissions.replacementWarning")}</p>
              </>
            )}
            {name === "deleteauth" && (
              <strong>
                {t("permissions.deletePermission", {
                  permission: String(data.permission),
                })}
              </strong>
            )}
            {(name === "linkauth" || name === "unlinkauth") && (
              <strong>
                {name === "linkauth"
                  ? t("permissions.requireFor", {
                      permission: String(data.requirement),
                    })
                  : t("permissions.removeThePermissionLinkFor")}{" "}
                {String(data.code)} ·{" "}
                {data.type === "*"
                  ? t("permissions.allActions")
                  : String(data.type)}
              </strong>
            )}
            {!multisig?.mode && (
              <p>
                {t("permissions.authorizedBy")}{" "}
                {signer?.actor ?? session.actor.toString()}@
                {signer?.permission ?? defaultPermission}
              </p>
            )}
          </section>
        );
      })}
      <div>
        <button type="button" onClick={cancel}>
          {t("common.cancel")}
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
          {multisig?.mode
            ? t("permissions.continueToMsig")
            : t("permissions.confirmInWallet")}
        </button>
      </div>
    </dialog>
  );
}
