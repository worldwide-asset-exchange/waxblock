import { Outlet } from "react-router";

import WalletTabs from "../components/wallet-tabs";

const Utilities = () => {
  return (
    <div className="form_box manage_form active">
      <WalletTabs
        label="Wallet utilities"
        base="/wallet/utilities"
        tabs={[
          ["keys", "Key Generator"],
          ["format-keys", "Format Keys"],
          ["cancel-deferred", "Cancel Deferred"],
          ["upload-contract", "Upload Contract"],
        ]}
      />

      <Outlet />
    </div>
  );
};

export default Utilities;
