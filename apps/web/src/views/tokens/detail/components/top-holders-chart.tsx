import { Link } from "react-router";

import { useTranslation } from "../../../../app/i18n";
import { amount, percent } from "../../market";
import type { Holder, rankHolders } from "../holder-distribution";

type Props = {
  holders: Holder[];
  distribution: ReturnType<typeof rankHolders>["distribution"];
  symbol: string;
};

const TopHoldersChart = ({ holders, distribution, symbol }: Props) => {
  const { t } = useTranslation();

  const { groups, issued, coverage, remaining } = distribution;
  const rows = [...holders.slice(0, 10), { account: null, share: remaining }];

  return (
    <>
      <p className="holder-coverage">
        {t("tokens.rankedSample", {
          count: holders.length,
          share: percent(coverage),
          supply: amount(issued, symbol),
        })}
      </p>
      <dl
        className="holder-concentration"
        aria-label={t("tokens.shareOfIssuedSupply")}
      >
        {groups.map(({ size, balance, share }) => (
          <div key={size}>
            <dt>{t("tokens.topAccounts", { count: size })}</dt>
            <dd>
              <strong>{percent(share)}</strong>
              <bdi dir="ltr">{amount(balance, symbol)}</bdi>
              <div className="holder-track" aria-hidden="true">
                <div style={{ width: `${share}%` }} />
              </div>
            </dd>
          </div>
        ))}
      </dl>
      <ol
        className="holder-distribution"
        aria-label={t("tokens.topHoldersAndRemainingIssuedSupply")}
      >
        {rows.map(({ account, share }, index) => (
          <li key={account ?? "remaining-supply"}>
            {account ? (
              <Link to={`/account/${account}`}>
                <span>{amount(index + 1)}</span> <bdi>{account}</bdi>
              </Link>
            ) : (
              <strong>{t("tokens.remainingSupply")}</strong>
            )}
            <div className="holder-track" aria-hidden="true">
              <div style={{ width: `${share}%` }} />
            </div>
            <span>{percent(share)}</span>
          </li>
        ))}
      </ol>
    </>
  );
};

export default TopHoldersChart;
