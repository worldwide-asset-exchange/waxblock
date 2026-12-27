import { useQuery } from "@tanstack/react-query";

import { useTranslation } from "../../../../../app/i18n";
import BlockchainApiManager from "../../../../../app/services/blockchainApiManager";
import { bytesFormat } from "../../../../../app/utilities/format";
import Ranking from "./ranking";

const TopRam = () => {
  const { t } = useTranslation();

  const { error, data: topRamHolders } = useQuery({
    queryKey: [`topRamHolders`],
    queryFn: () => BlockchainApiManager.getTopRamHolders(),
  });

  if (error) return <p>{t("common.errorFetching")}</p>;
  return (
    <Ranking
      rows={topRamHolders}
      label={t("home.totalRam")}
      format={(value) => bytesFormat(value, 2)}
    />
  );
};
export default TopRam;
