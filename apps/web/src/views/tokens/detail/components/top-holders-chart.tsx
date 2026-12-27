import { Link } from "react-router";

import { useTranslation } from "../../../../app/i18n";
import { percent } from "../../market";

type Props = {
  holders: { account: string; balance: number }[];
  issued: number;
};

const TopHoldersChart = ({ holders, issued }: Props) => {
  const { t } = useTranslation();

  const held = holders.reduce((sum, holder) => sum + holder.balance, 0);
  // Avoid displaying floating-point residue as a separate share.
  const remaining = issued - held;
  const rows = [
    ...holders,
    {
      account: null,
      balance:
        remaining > issued * Number.EPSILON * holders.length ? remaining : 0,
    },
  ];

  return (
    <ol
      className="holder-distribution"
      aria-label={t("tokens.topHoldersAndRemainingIssuedSupply")}
    >
      {rows.map(({ account, balance }, index) => {
        const share = (balance / issued) * 100;
        return (
          <li key={account ?? "remaining-supply"}>
            {account ? (
              <Link to={`/account/${account}`}>
                <span>{index + 1}</span>
                {account}
              </Link>
            ) : (
              <strong>{t("tokens.remainingSupply")}</strong>
            )}
            <div className="holder-track" aria-hidden="true">
              <div style={{ width: `${share}%` }} />
            </div>
            <span>{percent(share)}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default TopHoldersChart;
