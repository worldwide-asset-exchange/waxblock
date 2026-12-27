import { X } from "lucide-react";
import { use, useEffect } from "react";
import { useLocation } from "react-router";

import { WalletContext } from "../contexts/wallet-context";
import { useTranslation } from "../i18n";
import type { TransactionAlert } from "../types/blockchain";
import { getShortTrxId } from "../utilities/transaction";

import "../../views/wallet/wallet.css";

const titles = {
  success: "wallet.success",
  error: "wallet.error",
  warning: "wallet.warning",
  info: "common.wallet",
  signing: "wallet.signing",
  broadcasting: "wallet.broadcasting",
  submitted: "wallet.submitted",
  confirmed: "wallet.confirmed",
  finalityUnknown: "wallet.finalityUnknown",
  irreversible: "wallet.irreversible",
  rejected: "wallet.rejected",
  failed: "wallet.failed",
  unknown: "wallet.unknown",
} as const;

const WalletTransactionAlert = () => {
  const { t } = useTranslation();
  const wallet = use(WalletContext);
  const { pathname } = useLocation();
  const setTransactionAlert = wallet?.setTransactionAlert;

  useEffect(() => {
    return () => setTransactionAlert?.(null);
  }, [pathname, setTransactionAlert]);

  const alert = wallet?.transactionAlert;
  const canDismiss = !["signing", "broadcasting", "submitted"].includes(
    alert?.stage,
  );
  const urgent = alert?.type === "error" || alert?.type === "warning";
  const content = alert && (
    <>
      <strong>{t(titles[alert.stage ?? alert.type])}</strong>
      <p>
        {typeof alert.message === "string"
          ? alert.message
          : t(alert.message.key, { block: alert.message.block })}
      </p>
      {canDismiss && wallet.transactionPending && (
        <p>{t("wallet.unlockWallet")}</p>
      )}
      <TransactionLinks alert={alert} />
    </>
  );

  return (
    <div id="transactionAlertBox" data-type={alert?.type}>
      <div role="status" aria-atomic="true">
        {!urgent && content}
      </div>
      <div role="alert" aria-atomic="true">
        {urgent && content}
      </div>
      {alert && canDismiss && (
        <button
          type="button"
          aria-label={t("wallet.dismissWalletMessage")}
          onClick={wallet.dismissTransactionAlert}
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default WalletTransactionAlert;

function TransactionLinks({ alert }: { alert: TransactionAlert }) {
  const { t } = useTranslation();
  const action = alert?.walletTransaction?.actions?.[0];
  const proposal =
    (alert?.type === "success" || alert?.stage === "finalityUnknown") &&
    action?.account === "eosio.msig" &&
    action.name === "propose"
      ? action.data
      : null;
  return (
    <>
      {alert.transactionId && (
        <a
          href={`/transaction/${encodeURIComponent(alert.transactionId)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("wallet.viewTransaction", {
            id: getShortTrxId(alert.transactionId),
          })}
        </a>
      )}
      {proposal && (
        <a
          href={`/msig/${proposal.proposer}/${proposal.proposal_name}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("wallet.showMsig", { name: String(proposal.proposal_name) })}
        </a>
      )}
    </>
  );
}
