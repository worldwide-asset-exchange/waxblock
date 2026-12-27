import { useQuery } from "@tanstack/react-query";

import { useTranslation } from "../../../../../app/i18n";
import BlockchainApiManager from "../../../../../app/services/blockchainApiManager";
import { tokenFormat } from "../../../../../app/utilities/format";
import Ranking from "./ranking";

const TopHolders = () => {
  const { t } = useTranslation();

  const { error, data: topHolders } = useQuery({
    queryKey: [`topHolders`],
    queryFn: () => BlockchainApiManager.getTopHolders(),
  });

  if (error) return <p>{t("common.errorFetching")}</p>;
  return (
    <Ranking
      rows={topHolders}
      label={t("common.totalWax")}
      format={(value) => tokenFormat(value, 0)}
    />
  );
};
export default TopHolders;
