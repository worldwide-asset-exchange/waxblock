import { ChevronDown } from "lucide-react";
import { use, useState, type ComponentProps } from "react";
import Skeleton from "react-loading-skeleton";

import config from "../config";
import { WalletContext } from "../contexts/wallet-context";
import { useTranslation } from "../i18n";
import type { calculateBreakDown } from "../utilities/account";
import { formatUsdBalance } from "../utilities/account-prices";
import { tokenFormat } from "../utilities/format";
import ResourceUtilization from "./resource-utilization";

import "./account-overview.css";

type SummaryProps = {
  account?: ComponentProps<typeof ResourceUtilization>["account"] | null;
  breakdown: ReturnType<typeof calculateBreakDown>;
};

export default function AccountTotals({
  account,
  breakdown,
  compact = false,
  showStake = false,
}: SummaryProps & { compact?: boolean; showStake?: boolean }) {
  const { t } = useTranslation();
  const [resourcesOpen, setResourcesOpen] = useState(false);
  return (
    <div className="account-totals">
      <BalanceSummary account={account} breakdown={breakdown} />
      {compact && (
        <button
          type="button"
          className="account-resources"
          aria-expanded={resourcesOpen}
          onClick={() => setResourcesOpen((open) => !open)}
        >
          {t("account.stakingAndResources")}{" "}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {(!compact || resourcesOpen) && (
        <>
          <StakeSummary account={account} breakdown={breakdown} />
          {account ? (
            <ResourceUtilization account={account} showStake={showStake} />
          ) : (
            <Skeleton containerClassName="util_chart" height={150} />
          )}
        </>
      )}
    </div>
  );
}

function StakeSummary({ account, breakdown }: SummaryProps) {
  const { t } = useTranslation();

  const cpu = breakdown.cpuStakedSelf + breakdown.cpuStakedToOthers;
  const net = breakdown.netStakedSelf + breakdown.netStakedToOthers;

  return (
    <dl className="account-stakes">
      {[
        {
          label: t("account.totalStaked"),
          amount: cpu + net,
          detail: `CPU ${tokenFormat(cpu, 0)} / NET ${tokenFormat(net, 0)}`,
        },
        {
          label: t("account.stakedByOthers"),
          amount: breakdown.stakedByOthers,
        },
        { label: t("account.refunding"), amount: breakdown.unstaking },
      ].map(({ label, amount, detail }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {account ? (
              <bdi dir="ltr">
                {tokenFormat(amount, 3)} {config.token_symbol}
              </bdi>
            ) : (
              <Skeleton />
            )}
          </dd>
          {detail && account && <dd className="account-secondary">{detail}</dd>}
        </div>
      ))}
    </dl>
  );
}

function BalanceSummary({ account, breakdown }: SummaryProps) {
  const { tokenPrice } = use(WalletContext);
  const { t } = useTranslation();

  return (
    <dl className="account-balances">
      {(
        [
          [t("common.totalBalance"), breakdown.totalBalance],
          [t("common.available"), breakdown.liquidBalance],
        ] as const
      ).map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {account ? (
              <bdi dir="ltr">
                {tokenFormat(amount, 3)} {config.token_symbol}
              </bdi>
            ) : (
              <Skeleton />
            )}
          </dd>
          <dd className="account-secondary">
            {account ? formatUsdBalance(amount, tokenPrice) : <Skeleton />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
