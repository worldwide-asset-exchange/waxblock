import { Link } from "react-router";

import { translate, useTranslation, numberFormatter } from "../i18n";
import { chainInteger } from "../types/blockchain";
import { bytesFormat, microsecondsFormat } from "../utilities/format";

import "./resource-utilization.css";

type Limit = { current_used?: unknown; used?: unknown; max?: unknown };
type Resources = {
  ram_usage?: unknown;
  ram_quota?: unknown;
  cpu_limit?: Limit | null;
  net_limit?: Limit | null;
};

const percentage = numberFormatter({
  style: "percent",
  maximumFractionDigits: 1,
});
const resource = (
  name: "RAM" | "CPU" | "NET",
  usage: unknown,
  limit: unknown,
) => {
  const used = chainInteger(usage);
  const max = chainInteger(limit);
  const format = (value: number) =>
    name !== "CPU"
      ? bytesFormat(value, 2)
      : value < 1000
        ? `${value} μs`
        : microsecondsFormat(value, 2);
  const amount = used !== undefined && used >= 0 ? format(used) : null;
  if (max === -1)
    return {
      name,
      unlimited: true,
      label: translate("common.unlimited"),
      amount,
      percent: null,
    };
  if (max === 0 && used === 0)
    return { name, label: percentage.format(0), amount, percent: 0 };
  if (used === undefined || used < 0 || max === undefined || max <= 0)
    return {
      name,
      label: translate("common.unavailable"),
      amount,
      percent: null,
    };

  const percent = (used / max) * 100;
  const label =
    percent > 99.9 && percent < 100
      ? ">" + percentage.format(0.999)
      : percent > 0 && percent < 0.1
        ? "<" + percentage.format(0.001)
        : percentage.format(percent / 100);
  return { name, label, amount: `${amount} / ${format(max)}`, percent };
};

const ResourceUtilization = ({
  account,
  showStake = false,
}: {
  account: Resources;
  showStake?: boolean;
}) => {
  const { t } = useTranslation();

  const { ram_usage, ram_quota, cpu_limit, net_limit } = account;
  const resources = [
    resource("RAM", ram_usage, ram_quota),
    resource("CPU", cpu_limit?.current_used ?? cpu_limit?.used, cpu_limit?.max),
    resource("NET", net_limit?.current_used ?? net_limit?.used, net_limit?.max),
  ];
  const highest = Math.max(...resources.map(({ percent }) => percent ?? 0));

  return (
    <div className="util_chart">
      <div
        className="resource-meters"
        role="group"
        aria-label={t("common.resourceUsage")}
      >
        {resources.map(({ name, percent, label, amount, unlimited }) => {
          const limiting = highest > 0 && percent === highest;
          return (
            <div key={name} data-resource={name} data-limiting={limiting}>
              <div className="resource-reading">
                <strong>{name}</strong>
                {amount && <span className="resource-amount">{amount}</span>}
                <strong className="resource-value">{label}</strong>
              </div>
              {unlimited && <div className="resource-track" />}
              {percent !== null && (
                <div className="resource-track">
                  <meter
                    className="visually-hidden"
                    aria-label={t("common.usage", { name })}
                    min={0}
                    max={100}
                    value={Math.min(100, percent)}
                    aria-valuetext={
                      limiting
                        ? t("common.limitingUsage", { label, amount })
                        : t("common.usageSummary", { label, amount })
                    }
                  />
                  <div style={{ width: `${Math.min(100, percent)}%` }} />
                </div>
              )}
            </div>
          );
        })}
        {showStake && (
          <Link to="/wallet/resources">{t("common.stakeResources")}</Link>
        )}
      </div>
    </div>
  );
};

export default ResourceUtilization;
