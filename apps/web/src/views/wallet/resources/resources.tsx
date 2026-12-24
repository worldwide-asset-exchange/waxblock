import { Outlet } from "react-router";

import WalletTabs from "../components/wallet-tabs";

const Resources = () => {
  return (
    <div className="form_box manage_form active">
      <h2>Manage CPU/NET</h2>

      <WalletTabs
        label="Wallet resources"
        base="/wallet/resources"
        tabs={[
          ["stake", "Stake"],
          ["unstake", "Unstake"],
          ["refund", "Refund"],
        ]}
      />

      <Outlet />
    </div>
  );
};

export default Resources;
