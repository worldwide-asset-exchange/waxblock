import { X } from "lucide-react";
import { use, useEffect } from "react";
import { useLocation } from "react-router";

import { WalletContext } from "../contexts/wallet-context";
import type { TransactionAlert } from "../types/blockchain";
import { getShortTrxId } from "../utilities/transaction";

import "../../views/wallet/wallet.css";

const titles = {
  success: "Success",
  error: "Error",
  warning: "Warning",
  info: "Wallet",
  signing: "Sign transaction",
  broadcasting: "Broadcasting transaction",
  submitted: "Transaction submitted",
  confirmed: "Transaction confirmed",
  finalityUnknown: "Finality unknown",
  irreversible: "Transaction irreversible",
  rejected: "Wallet request rejected",
  failed: "Transaction failed",
  unknown: "Transaction status unknown",
};

const WalletTransactionAlert = () => {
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
      <strong>{titles[alert.stage ?? alert.type]}</strong>
      <p>{alert.message}</p>
      {canDismiss && wallet.transactionPending && (
        <p>Dismiss this message to unlock the wallet.</p>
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
          aria-label="Dismiss wallet message"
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
          View transaction {getShortTrxId(alert.transactionId)}…
        </a>
      )}
      {proposal && (
        <a
          href={`/msig/${proposal.proposer}/${proposal.proposal_name}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Show MSIG {String(proposal.proposal_name)}
        </a>
      )}
    </>
  );
}
