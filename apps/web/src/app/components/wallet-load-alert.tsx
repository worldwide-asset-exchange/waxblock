import { useContext } from "react";
import { WalletContext } from "../contexts/wallet-context";

const WalletLoadAlert = () => {
  const wallet = useContext(WalletContext);
  if (!wallet?.walletLoadFailed) return null;

  return (
    <div className="cont_sec">
      <p role="alert">Wallet tools could not load.</p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => window.location.reload()}
      >
        Reload page
      </button>
    </div>
  );
};

export default WalletLoadAlert;
