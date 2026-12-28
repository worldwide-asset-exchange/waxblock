import { useQuery } from "@tanstack/react-query";
import { APIClient } from "@wharfkit/antelope";
import { addHours, addMonths, isAfter, isBefore } from "date-fns";
import { use, useMemo, useState } from "react";
import Countdown from "react-countdown";
import { Helmet } from "react-helmet-async";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import {
  calculateVoterFunding,
  fetchWaxInflationPolicy,
} from "../../../app/services/waxInflation";
import { dateToISO, formatTimestamp } from "../../../app/utilities/date";
import { tokenFormat } from "../../../app/utilities/format";

function stringToBigInt(value: string | number) {
  return BigInt(value.toString().split(".")[0]);
}

function dateToBigInt(value: string) {
  const date = new Date(dateToISO(value) || value).getTime();
  return BigInt(date * 1000);
}

const GbmRewards = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session, walletAccount } = wallet;

  const [nextGenesisRewards, setNextGenesisRewards] = useState(0);
  const { data: inflationPolicy, isError: policyError } = useQuery({
    queryKey: ["waxInflationPolicy", config.chain_id, config.endpoints.default],
    queryFn: () =>
      fetchWaxInflationPolicy(new APIClient({ url: config.endpoints.default })),
    enabled: Boolean(session),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });
  const toDate = (value) => new Date(dateToISO(value) || value);
  /* global BigInt */

  const actor = session?.actor.toString();
  const { data: global } = useQuery({
    queryKey: ["gbmGlobal", config.endpoints.default],
    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: "eosio",
        table: "global",
        limit: 1,
      }),
  });
  const { data: currencyStats } = useQuery({
    queryKey: ["gbmCurrencyStats", config.endpoints.default],
    queryFn: () =>
      BlockchainApiManager.getCurrencyStats({
        code: "eosio.token",
        symbol: "WAX",
      }),
  });
  const { data: genesis } = useQuery({
    queryKey: ["gbmGenesis", config.endpoints.default, actor],
    enabled: Boolean(actor),
    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: actor,
        table: "genesis",
        limit: 1,
      }),
  });
  const { data: voters } = useQuery({
    queryKey: ["gbmVoters", config.endpoints.default, actor],
    enabled: Boolean(actor),
    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: "eosio",
        table: "voters",
        lower_bound: actor,
        upper_bound: actor,
        limit: 1,
      }),
  });

  const calculateNextGenesisRewards = () => {
    const rewardsPerDay = parseFloat(genesis.rows[0].balance) / 1096;
    const currentDate = new Date();
    const lastClaimDate = toDate(genesis.rows[0].last_claim_time);
    const nextGenesisRewards =
      (rewardsPerDay / 86400) *
      Math.max(0, (currentDate.getTime() - lastClaimDate.getTime()) / 1000);
    setNextGenesisRewards(nextGenesisRewards);
  };

  const nextVotersRewards = useMemo(() => {
    if (!inflationPolicy || policyError) return null;
    const voter = walletAccount?.account?.voter_info;
    const state = global?.rows?.[0];
    const token_supply = currencyStats
      ? parseFloat(currencyStats.WAX.supply)
      : null;

    if (
      voter?.unpaid_voteshare == null ||
      voter.unpaid_voteshare_change_rate == null ||
      !voter.unpaid_voteshare_last_updated ||
      !state ||
      !token_supply
    )
      return 0;

    const ct = BigInt(new Date().getTime() * 1000);

    const microsPerSecond = 1_000_000n;
    const WAX_DECIMAL_PLACES = Math.pow(10, 8);
    const multiplier = 1_000_000_000_000n;
    const usecs_since_last_fill =
      ct - dateToBigInt(state.last_pervote_bucket_fill);
    const to_voters = calculateVoterFunding(
      token_supply * WAX_DECIMAL_PLACES,
      Number(usecs_since_last_fill) / 1_000_000,
      inflationPolicy,
    );
    const bucket = stringToBigInt(state.voters_bucket) + to_voters;
    const total =
      stringToBigInt(state.total_unpaid_voteshare) +
      (stringToBigInt(state.total_voteshare_change_rate) *
        (ct - dateToBigInt(state.total_unpaid_voteshare_last_updated))) /
        microsPerSecond;
    if (total === 0n) return 0;
    const unpaid =
      stringToBigInt(voter.unpaid_voteshare) +
      (stringToBigInt(voter.unpaid_voteshare_change_rate) *
        (ct - dateToBigInt(voter.unpaid_voteshare_last_updated))) /
        microsPerSecond;
    const reward = (bucket * ((multiplier * unpaid) / total)) / multiplier;
    return Number(reward > bucket ? bucket : reward) / WAX_DECIMAL_PLACES;
  }, [walletAccount, global, currencyStats, inflationPolicy, policyError]);

  const [nextGenesisClaimDate] = useState(() =>
    addMonths(new Date(), 1).getTime(),
  );

  const nextVotersClaimDate = useMemo(() => {
    if (voters?.rows[0]?.last_claim_time) {
      const votersClaimDate = addHours(
        toDate(voters.rows[0].last_claim_time),
        24,
      );
      if (isAfter(votersClaimDate, new Date())) {
        return votersClaimDate.getTime();
      }
    }
    return null;
  }, [voters]);

  const claim = (type: "genesis" | "voter" | "both") => {
    if (!actor) return;
    const actions = [];
    if (type === "genesis" || type === "both") {
      actions.push({
        account: "eosio",
        name: "claimgenesis",
        data: {
          claimer: actor,
        },
      });
    }

    if (type === "voter" || type === "both") {
      actions.push({
        account: "eosio",
        name: "claimgbmvote",
        data: {
          owner: actor,
        },
      });
    }

    wallet.submitTransaction({
      type: "claim",
      account: { account: null, permission: "active" },
      actions,
    });
  };

  return (
    <>
      <Helmet>
        <title>{t("wallet.gbmrewardsWalletWaxExplorer")}</title>
      </Helmet>

      <div className="form_box active">
        <form className="forms_type active">
          <h1 className="page-heading">
            {t("wallet.genesisAndVotingRewards")}
          </h1>
          {!session ? (
            <p>{t("wallet.loginToClaim")}</p>
          ) : (
            <>
              <GenesisRewards
                genesis={genesis}
                toDate={toDate}
                nextGenesisClaimDate={nextGenesisClaimDate}
                calculateNextGenesisRewards={calculateNextGenesisRewards}
                nextGenesisRewards={nextGenesisRewards}
              />
              <VoterRewards
                voters={voters}
                nextVotersClaimDate={nextVotersClaimDate}
                nextVotersRewards={nextVotersRewards}
              />

              <br />
              <ClaimButtons
                genesis={genesis}
                toDate={toDate}
                nextGenesisClaimDate={nextGenesisClaimDate}
                claim={claim}
                voters={voters}
                nextVotersClaimDate={nextVotersClaimDate}
              />
            </>
          )}
        </form>
      </div>
    </>
  );
};

export default GbmRewards;

function GenesisRewards({
  genesis,
  toDate,
  nextGenesisClaimDate,
  calculateNextGenesisRewards,
  nextGenesisRewards,
}) {
  const { t } = useTranslation();

  return (
    <>
      {genesis &&
        genesis.rows.length > 0 &&
        isBefore(
          toDate(genesis.rows[0].last_claim_time),
          new Date(1656633600 * 1000),
        ) && (
          <>
            <p>
              <strong>{t("wallet.lastGenesisClaim")}</strong>&nbsp;
              {formatTimestamp(
                genesis.rows[0].last_claim_time,
                "MMM dd yyyy, HH:mm:ss",
              )}
            </p>
            <p>
              <strong>{t("wallet.nextGenesisClaim")}</strong>&nbsp;
              {nextGenesisClaimDate ? (
                <Countdown
                  date={nextGenesisClaimDate}
                  renderer={({ hours, minutes, seconds, completed }) => {
                    if (completed) {
                      // Render a completed state
                      return t("wallet.now");
                    } else {
                      calculateNextGenesisRewards();

                      // Render a countdown
                      return (
                        <span>
                          {hours} {t("wallet.hours")} {minutes}{" "}
                          {t("wallet.minutes")} {seconds} {t("wallet.seconds")}
                        </span>
                      );
                    }
                  }}
                />
              ) : (
                t("wallet.now")
              )}
            </p>
            <p>
              <strong>{t("wallet.nextGenesisRewards")}</strong>&nbsp;
              {tokenFormat(
                nextGenesisRewards > 0 ? nextGenesisRewards : 0,
                config.token_precision,
              )}{" "}
              WAX
            </p>

            <br />
          </>
        )}
    </>
  );
}

function VoterRewards({ voters, nextVotersClaimDate, nextVotersRewards }) {
  const { t } = useTranslation();

  return (
    <>
      {voters && voters.rows.length ? (
        <>
          <p>
            <strong>{t("wallet.lastVoterClaim")}</strong>&nbsp;
            {formatTimestamp(
              voters && voters.rows[0] && voters.rows[0].last_claim_time,
              "MMM dd yyyy, HH:mm:ss",
            )}
          </p>
          <p>
            <strong>{t("wallet.nextVoterClaim")}</strong>&nbsp;
            {nextVotersClaimDate ? (
              <Countdown
                date={nextVotersClaimDate}
                renderer={({ hours, minutes, seconds, completed }) => {
                  if (completed) {
                    // Render a completed state
                    return t("wallet.now");
                  } else {
                    // Render a countdown
                    return (
                      <span>
                        {hours} {t("wallet.hours")} {minutes}{" "}
                        {t("wallet.minutes")} {seconds} {t("wallet.seconds")}
                      </span>
                    );
                  }
                }}
              />
            ) : (
              t("wallet.now")
            )}
          </p>
          <p>
            <strong>{t("wallet.nextVoterRewards")}</strong>&nbsp;{" "}
            {nextVotersRewards === null
              ? t("common.unavailable")
              : `${tokenFormat(Math.max(0, nextVotersRewards))} WAX`}
          </p>
        </>
      ) : (
        <p>{t("wallet.notVotingForBpsOrAProxy")}</p>
      )}
    </>
  );
}

function ClaimButtons({
  genesis,
  toDate,
  nextGenesisClaimDate,
  claim,
  voters,
  nextVotersClaimDate,
}) {
  const { t } = useTranslation();

  return (
    <div className="field_row1">
      {genesis &&
      genesis.rows.length > 0 &&
      isBefore(
        toDate(genesis.rows[0].last_claim_time),
        new Date(1656633600 * 1000),
      ) ? (
        <>
          <input
            type="button"
            value={t("wallet.claimGenesis")}
            style={{
              background: !nextGenesisClaimDate ? "#7D70F6" : "#404047",
            }}
            onClick={() => {
              if (nextGenesisClaimDate) return;
              claim("genesis");
            }}
          />
          &nbsp;
        </>
      ) : null}
      {voters && voters.rows.length ? (
        <>
          <input
            type="button"
            value={t("wallet.claimVote")}
            style={{
              background: !nextVotersClaimDate ? "#7D70F6" : "#404047",
            }}
            onClick={() => {
              if (nextVotersClaimDate) return;
              claim("voter");
            }}
          />
          &nbsp;
        </>
      ) : null}
      {genesis &&
      genesis.rows.length > 0 &&
      isBefore(
        toDate(genesis.rows[0].last_claim_time),
        new Date(1656633600 * 1000),
      ) &&
      voters &&
      voters.rows.length ? (
        <>
          <input
            type="button"
            value={t("wallet.claimBoth")}
            style={{
              background:
                !nextGenesisClaimDate && !nextVotersClaimDate
                  ? "#7D70F6"
                  : "#404047",
            }}
            onClick={() => {
              if (nextGenesisClaimDate && nextVotersClaimDate) return;
              claim("both");
            }}
          />
        </>
      ) : null}
    </div>
  );
}
