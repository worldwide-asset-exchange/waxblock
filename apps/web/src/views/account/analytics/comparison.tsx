import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import config from "../../../app/config";
import { numberFormatter, useTranslation } from "../../../app/i18n";
import { formatTimestamp } from "../../../app/utilities/date";
import { numberFormat } from "../../../app/utilities/format";
import { formatUnits } from "./format";
import { type Analytics, loadBatch, summarize } from "./history";

const change = numberFormatter({ signDisplay: "exceptZero" });

export default function Comparison({
  data,
  account,
}: {
  data: Analytics;
  account: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="analytics-comparison"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("account.compare")}</summary>
      {open && <Previous data={data} account={account} />}
    </details>
  );
}

function Previous({ data, account }: { data: Analytics; account: string }) {
  const { t } = useTranslation();
  const end = data.start - 1;
  const start = end - (data.end - data.start);
  const query = useQuery({
    queryKey: [
      "accountAnalyticsPrevious",
      config.chain_id,
      data.endpoint,
      account,
      start,
      end,
    ],
    queryFn: async ({ signal }) => {
      const batch = await loadBatch(
        account,
        { start, end },
        signal,
        data.endpoint,
      );
      if (batch.coverage === "interrupted")
        throw new Error("Previous history interrupted");
      return summarize(account, [batch]);
    },
    refetchOnReconnect: false,
    staleTime: 60000,
  });
  if (query.isPending) return <p role="status">{t("account.comparing")}</p>;
  if (query.isError) return <p role="alert">{t("account.comparisonError")}</p>;
  const previous = query.data;
  if (!previous.canCompare)
    return <p role="status">{t("account.comparisonUnavailable")}</p>;
  const labels = {
    transactions: t("common.transactions"),
    actions: t("common.actions"),
    incoming: t("account.received"),
    outgoing: t("account.sent"),
    net: t("account.netFlow"),
  };
  return (
    <>
      <p role="status">
        {t("account.previousWindow", {
          start: formatTimestamp(start, "PP HH:mm", true),
          end: formatTimestamp(end, "PP HH:mm", true),
        })}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("account.chartMetric")}</th>
            <th scope="col">{t("account.previous")}</th>
            <th scope="col">{t("account.change")}</th>
          </tr>
        </thead>
        <tbody>
          {(
            ["transactions", "actions", "incoming", "outgoing", "net"] as const
          ).map((key) => {
            const prior = previous[key];
            const count = key === "transactions" || key === "actions";
            return (
              <tr key={key}>
                <th scope="row">
                  {labels[key]} {!count && config.token_symbol}
                </th>
                <td>
                  <bdi dir="ltr">
                    {typeof prior === "bigint"
                      ? formatUnits(prior, key === "net")
                      : numberFormat(prior)}
                  </bdi>
                </td>
                <td>
                  <bdi dir="ltr">
                    {count
                      ? change.format(data[key] - previous[key])
                      : formatUnits(data[key] - previous[key], true)}
                  </bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
