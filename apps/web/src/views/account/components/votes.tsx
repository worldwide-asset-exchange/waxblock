import { Link } from "react-router";

import config from "../../../app/config";
import { Trans, useTranslation } from "../../../app/i18n";
import { calculateVotingPower } from "../../../app/utilities/account";
import { currencyFormat, tokenFormat } from "../../../app/utilities/format";

const Votes = ({ account }) => {
  const { t } = useTranslation();

  if (!account) return;

  const votingPower = calculateVotingPower({ account });

  return (
    <div style={{ margin: "0 0 20px" }}>
      {account ? (
        <>
          {account.voter_info &&
          (account.voter_info.proxy !== "" ||
            account.voter_info.producers.length) ? (
            <>
              <p style={{ paddingBottom: "10px" }}>
                <strong>{t("account.accountVoteStrength")}</strong>{" "}
                {currencyFormat(
                  (votingPower.voting_power_decay / votingPower.voting_power) *
                    100 || 0,
                )}
                % ({tokenFormat(votingPower.voting_power_decay)} /{" "}
                {tokenFormat(votingPower.voting_power)} {config.token_symbol})
              </p>

              {account.voter_info && account.voter_info.is_proxy === 1 ? (
                <p style={{ paddingBottom: "10px" }}>
                  {t("account.proxyVoteWeight", {
                    weight: tokenFormat(votingPower.voting_power_proxied),
                    symbol: config.token_symbol,
                  })}
                </p>
              ) : null}

              {account.voter_info && account.voter_info.proxy !== "" ? (
                <p style={{ paddingBottom: "10px" }}>
                  <Trans
                    i18nKey="account.proxyAccount"
                    components={{
                      proxy: (
                        <Link
                          to={"/account/" + account.voter_info.proxy}
                          style={{ color: "#7D70F6" }}
                        >
                          {account.voter_info.proxy}
                        </Link>
                      ),
                    }}
                  />
                </p>
              ) : null}

              <ProducerVotes account={account} />
            </>
          ) : (
            <>
              <p style={{ paddingBottom: "10px" }}>
                {t("account.thisAccountHasNotVotedForValidators")}{" "}
                <Link to={`/wallet/vote`} className="more_btn">
                  {t("account.voteNow")}
                </Link>
              </p>
            </>
          )}
        </>
      ) : null}
    </div>
  );
};

export default Votes;

function ProducerVotes({ account }) {
  const { t } = useTranslation();

  return (
    <>
      {account.voter_info && account.voter_info.producers.length ? (
        <p style={{ paddingBottom: "10px" }}>
          {t("account.votingFor", {
            count: account.voter_info.producers.length,
          })}
          <br />
          {account.voter_info.producers.map((producer) => (
            <span
              key={producer}
              style={{ display: "inline-block", width: "150px" }}
            >
              <Link to={`/account/${producer}`} style={{ color: "#7D70F6" }}>
                {producer}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
    </>
  );
}
