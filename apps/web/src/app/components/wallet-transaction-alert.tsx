import type { TransactionAlert } from "../types/blockchain";
import { useContext, useEffect } from "react";
import { X } from "lucide-react";
import { useLocation } from "react-router";
import { WalletContext } from "../contexts/wallet-context";
import { getShortTrxId } from "../utilities/transaction";

const titles = {
  success: "Success",
  error: "Error",
  warning: "Warning",
  info: "Wallet",
};

const WalletTransactionAlert = () => {
  const wallet = useContext(WalletContext);
  const { pathname } = useLocation();
  const setTransactionAlert = wallet?.setTransactionAlert;

  useEffect(() => {
    return () => setTransactionAlert?.(null);
  }, [pathname, setTransactionAlert]);

  const alert: TransactionAlert = wallet?.transactionPending
    ? { type: "info" as const, message: "Waiting for wallet confirmation…" }
    : wallet?.transactionAlert;
  const action = alert?.walletTransaction?.actions?.[0];
  const proposal =
    alert?.type === "success" &&
    action?.account === "eosio.msig" &&
    action.name === "propose"
      ? action.data
      : null;
  const urgent = alert?.type === "error" || alert?.type === "warning";
  const content = alert && (
    <>
      <strong>{titles[alert.type]}</strong>
      <p>{alert.message}</p>
      {alert.transactionId && (
        <a
          href={`/transaction/${alert.transactionId}`}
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

  return (
    <div id="transactionAlertBox" data-type={alert?.type}>
      <div role="status" aria-atomic="true">
        {!urgent && content}
      </div>
      <div role="alert" aria-atomic="true">
        {urgent && content}
      </div>
      {alert && !wallet.transactionPending && (
        <button
          type="button"
          aria-label="Dismiss wallet message"
          onClick={() => setTransactionAlert(null)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default WalletTransactionAlert;
