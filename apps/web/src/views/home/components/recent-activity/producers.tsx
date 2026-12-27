import { useQuery } from "@tanstack/react-query";
import Skeleton from "react-loading-skeleton";
import { Link } from "react-router";

import config from "../../../../app/config";
import { useTranslation, numberLocale } from "../../../../app/i18n";
import ApiManager from "../../../../app/services/apiManager";
import LocalnetManager from "../../../../app/services/localnetManager";
import { getMediaUrl } from "../../../../app/utilities/media";
import { randomNoImageByName } from "../../../../app/utilities/random";

const Producers = ({ producer }: { producer?: string }) => {
  const { t } = useTranslation();

  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["producers"],
    queryFn: () =>
      config.network_type === "localnet"
        ? LocalnetManager.getProducers()
        : ApiManager.getProducers(),
  });

  if (isPending) return <Skeleton height={38} count={5} />;
  if (!data?.producers?.length) {
    return (
      <p role="status">
        {isError
          ? t("home.unableToLoadGuildRankings")
          : t("home.noGuildRankingsAvailable")}{" "}
        <button type="button" onClick={() => refetch()}>
          {t("common.retry")}
        </button>
      </p>
    );
  }

  const activeCount = Number(data.metadata?.active_producer_count) || 21;

  return (
    <table className="home-guilds" aria-label={t("common.guildRankings")}>
      <thead>
        <tr>
          <th scope="col">{t("common.rank")}</th>
          <th scope="col">{t("home.guild")}</th>
          <th scope="col">{t("common.status")}</th>
          <th scope="col">{t("home.weightedVotes")}</th>
          <th scope="col">{t("common.location")}</th>
        </tr>
      </thead>
      <tbody>
        {data.producers.map((guild) => (
          <tr key={guild.owner}>
            <td>{guild.rank}</td>
            <td>
              <Link to={`/account/${guild.owner}`}>
                <img
                  src={
                    getMediaUrl(guild.logo) ||
                    `/${randomNoImageByName(guild.owner)}`
                  }
                  onError={({ currentTarget }) => {
                    const fallback = `/${randomNoImageByName(guild.owner)}`;
                    if (currentTarget.getAttribute("src") !== fallback)
                      currentTarget.src = fallback;
                  }}
                  loading="lazy"
                  width={26}
                  height={26}
                  alt=""
                />
                {guild.owner}
              </Link>
            </td>
            <td>
              <span data-producing={guild.owner === producer}>
                {guild.owner === producer
                  ? t("home.producing")
                  : guild.rank <= activeCount
                    ? t("home.top", { rank: activeCount })
                    : t("home.standby")}
              </span>
            </td>
            <td>{guild.weighted_votes?.toLocaleString(numberLocale) ?? "—"}</td>
            <td>{guild.country_name || guild.location_name || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export default Producers;
