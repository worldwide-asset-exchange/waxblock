import { Download } from "lucide-react";
import { useState } from "react";

import { useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";

const DownloadTransfersContent = ({ account_name }) => {
  const { t } = useTranslation();

  const [downloader, setDownloader] = useState({
    isLoading: false,
    isError: false,
    isSuccess: false,
  });

  const downloadTransfers = async () => {
    setDownloader((downloader) => ({
      ...downloader,
      isLoading: true,
      isError: false,
      isSuccess: false,
    }));

    try {
      const actions = [];
      const limit = 500;
      for (let skip = 0; skip < 5000; skip += limit) {
        const results = await BlockchainApiManager.getV2Actions(account_name, {
          limit,
          skip,
          sort: "desc",
          filter: "eosio.token:transfer",
        });
        const batch = results.actions ?? [];
        actions.push(...batch);
        if (batch.length < limit || actions.length >= results.total?.value)
          break;
      }

      const blob = new Blob([generateCsv(actions)], {
        type: "text/csv;charset=utf-8",
      });
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = account_name + "_transfers.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloader((downloader) => ({ ...downloader, isSuccess: true }));
    } catch {
      setDownloader((downloader) => ({ ...downloader, isError: true }));
    }

    setDownloader((downloader) => ({ ...downloader, isLoading: false }));
  };

  const generateCsv = (actions) => {
    const csvHeaders = ["Datetime", "Sender", "Receiver", "WAX Amount", "Memo"];
    const rows = actions.map((action) => {
      const data = action.act?.data;
      return [
        action.timestamp || action["@timestamp"],
        data?.from,
        data?.to,
        data?.amount ?? data?.quantity?.split(" ")[0],
        // CSV quoting alone doesn't prevent spreadsheet formula evaluation.
        /^\s*[=+@-]/.test(data?.memo) ? "'" + data.memo : data?.memo,
      ];
    });
    return [csvHeaders, ...rows]
      .map(
        (row) =>
          row
            .map((value) => '"' + String(value ?? "").replace(/"/g, '""') + '"')
            .join(",") + "\n",
      )
      .join("");
  };

  return (
    <div className="activity-export">
      <button
        type="button"
        title={t("account.downloadTransfers")}
        aria-label={t("account.downloadTransfersCsv")}
        disabled={downloader.isLoading}
        onClick={downloadTransfers}
      >
        <Download size={16} aria-hidden="true" />
        {downloader.isLoading ? t("account.preparing") : t("account.waxCsv")}
      </button>
      <span role="status">
        {downloader.isError
          ? t("account.downloadFailedTryAgain")
          : downloader.isSuccess
            ? t("account.csvReady")
            : ""}
      </span>
    </div>
  );
};

const DownloadTransfers = ({ account_name }) => (
  <DownloadTransfersContent key={account_name} account_name={account_name} />
);

export default DownloadTransfers;
