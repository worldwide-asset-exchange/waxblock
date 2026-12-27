import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";

import { TableHead, LoadingRows } from "../../../../app/components/table-parts";
import Icon from "../../../../app/components/ui/Icon";
import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation, numberLocale } from "../../../../app/i18n";
import ApiManager from "../../../../app/services/apiManager";
import LocalnetManager from "../../../../app/services/localnetManager";
import { calculateVotingPower } from "../../../../app/utilities/account";
import { currencyFormat, tokenFormat } from "../../../../app/utilities/format";
import { getMediaUrl } from "../../../../app/utilities/media";
import { randomNoImageByName } from "../../../../app/utilities/random";

//import producersData from "../../../../dummy-data/producers.json";

const Producers = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session, walletAccount, setTransactionAlert } = wallet;
  //const [producers, setProducers] = useState(producersData);
  const { account } = walletAccount;
  const savedVoteProducers =
    wallet.walletAccount?.account?.voter_info?.producers || [];
  const accountActor = session?.actor?.toString() ?? "";
  const [voteProducers, setVoteProducers] = useState(savedVoteProducers);
  const selected = new Set(voteProducers);
  const [syncedActor, setSyncedActor] = useState(accountActor);
  if (accountActor !== syncedActor) {
    setSyncedActor(accountActor);
    setVoteProducers(savedVoteProducers);
  }

  const {
    //  isLoading,
    // error,
    data: producers,
    refetch,
  } = useQuery({
    queryKey: [`producers`],

    queryFn: () =>
      config.network_type === "localnet"
        ? LocalnetManager.getProducers()
        : ApiManager.getProducers(),

    enabled: false,
  });

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      refetch();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [refetch]);

  const changeSelection = (next: string[]) => {
    setVoteProducers(next);
    setTransactionAlert(
      next.length > 30
        ? {
            type: "warning",
            message: t("vote.pleaseSelectAMaximumOf30Producers"),
          }
        : null,
    );
  };

  const addVoteProducer = (owner: string) =>
    changeSelection([...voteProducers, owner]);
  const removeVoteProducer = (owner: string) =>
    changeSelection(voteProducers.filter((producer) => producer !== owner));

  const handleClick = () => {
    const voteProducersSorted = [...voteProducers].sort();
    console.log(voteProducersSorted);

    wallet.submitTransaction({
      type: "voteproducer",
      actions: [
        {
          account: "eosio",
          name: "voteproducer",
          data: {
            voter: session ? session.actor.toString() : "",
            proxy: "",
            producers: voteProducersSorted,
          },
        },
      ],
    });
  };

  const votingPower = calculateVotingPower({ account });

  return (
    <>
      <Helmet>
        <title>{t("vote.voteProducersWalletWaxExplorer")}</title>
      </Helmet>

      <div id="producers" className="forms_type active">
        <h3>
          {t("vote.producersSelected", { count: voteProducers.length })}
          <input
            type="button"
            className="side_btn"
            value={t("vote.vote")}
            onClick={() => handleClick()}
          />
          <span className="select-ct">
            {t("vote.selectedCount", { count: voteProducers.length })}
          </span>
        </h3>
        {walletAccount && walletAccount.account ? (
          <>
            <p>
              <strong>{t("vote.voteStrength")}</strong>{" "}
              {currencyFormat(
                (votingPower.voting_power_decay / votingPower.voting_power) *
                  100,
              )}
              % ({tokenFormat(votingPower.voting_power_decay)} /{" "}
              {tokenFormat(votingPower.voting_power)} WAX)
            </p>
          </>
        ) : null}

        <br />

        <div className="votes">
          {voteProducers.map((voteProducer) => {
            return (
              <span className="vote_name" data-vote="vote1" key={voteProducer}>
                {voteProducer}
                <button
                  type="button"
                  aria-label={t("vote.remove", { producer: voteProducer })}
                  className="close_vote"
                  onClick={() => removeVoteProducer(voteProducer)}
                >
                  <Icon name="x" />
                </button>
              </span>
            );
          })}
        </div>

        <div className="producers_inner">
          <table>
            <TableHead
              columns={[
                t("common.select"),
                t("common.rank"),
                t("common.account"),
                t("vote.weightedVotes"),
                t("common.location"),
              ]}
            />
            <tbody>
              {!producers && <LoadingRows columns={5} />}
              {producers?.producers?.length > 0 &&
                producers.producers.map((producer) => (
                  <tr key={producer.owner}>
                    <td>
                      <button
                        type="button"
                        aria-label={t("vote.voteFor", {
                          producer: producer.owner,
                        })}
                        aria-pressed={selected.has(producer.owner)}
                        className={`checkbox ${
                          selected.has(producer.owner) ? "active" : ""
                        }`}
                        onClick={() => {
                          if (selected.has(producer.owner)) {
                            removeVoteProducer(producer.owner);
                          } else {
                            addVoteProducer(producer.owner);
                          }
                        }}
                      ></button>
                    </td>
                    <td>{producer.rank}</td>
                    <td>
                      <img
                        src={
                          getMediaUrl(producer.logo) ||
                          `/${randomNoImageByName(producer.owner)}`
                        }
                        alt=""
                        // width={30}
                        // height={30}
                        style={{ width: "30px" }}
                      />
                      <Link
                        to={`/account/${producer.owner}`}
                        style={{ position: "relative", left: "10px" }}
                      >
                        {producer.owner}
                      </Link>
                    </td>
                    <td>
                      {producer.weighted_votes.toLocaleString(numberLocale)}
                    </td>
                    <td>{producer.location_name || producer.location}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default Producers;
