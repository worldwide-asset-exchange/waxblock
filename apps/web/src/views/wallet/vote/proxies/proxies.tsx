import { use, useState } from "react";
import { Helmet } from "react-helmet-async";

import ProxyTable from "../../../../app/components/proxy-table";
import ScrollableTable from "../../../../app/components/ui/ScrollableTable";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";

const Proxies = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const savedVoteProxy =
    wallet.walletAccount?.account?.voter_info?.proxy || null;
  const accountActor = session?.actor?.toString() ?? "";
  const [voteProxy, setVoteProxy] = useState(savedVoteProxy);
  const [syncedActor, setSyncedActor] = useState(accountActor);
  if (accountActor !== syncedActor) {
    setSyncedActor(accountActor);
    setVoteProxy(savedVoteProxy);
  }

  const handleClick = () => {
    wallet.submitTransaction({
      type: "voteproducer",
      actions: [
        {
          account: "eosio",
          name: "voteproducer",
          data: {
            voter: accountActor,
            proxy: voteProxy,
            producers: [],
          },
        },
      ],
    });
  };

  return (
    <>
      <Helmet>
        <title>{t("vote.voteProxiesWalletWaxExplorer")}</title>
      </Helmet>

      <div id="proxies" className="forms_type active">
        <h2 className="vote-selection">
          {t("vote.selectedProxy")} {voteProxy}
          <input
            type="button"
            className="side_btn"
            value={t("vote.vote")}
            onClick={handleClick}
          />
        </h2>

        <ScrollableTable label={t("common.proxies")} className="proxies_inner">
          <ProxyTable
            selection={{ value: voteProxy, onChange: setVoteProxy }}
          />
        </ScrollableTable>
      </div>
    </>
  );
};

export default Proxies;
