import { useQuery } from "@tanstack/react-query";
import Skeleton from "react-loading-skeleton";
import { Link } from "react-router";

import config from "../../../../app/config";
import ApiManager from "../../../../app/services/apiManager";
import LocalnetManager from "../../../../app/services/localnetManager";
import { getMediaUrl } from "../../../../app/utilities/media";
import { randomNoImageByName } from "../../../../app/utilities/random";

const Producers = ({ producer }: { producer?: string }) => {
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
          ? "Unable to load guild rankings."
          : "No guild rankings available."}{" "}
        <button type="button" onClick={() => refetch()}>
          Retry
        </button>
      </p>
    );
  }

  const activeCount = Number(data.metadata?.active_producer_count) || 21;

  return (
    <table className="home-guilds" aria-label="Guild rankings">
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Guild</th>
          <th scope="col">Status</th>
          <th scope="col">Weighted votes</th>
          <th scope="col">Location</th>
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
                  ? "Producing"
                  : guild.rank <= activeCount
                    ? `Top ${activeCount}`
                    : "Standby"}
              </span>
            </td>
            <td>{guild.weighted_votes?.toLocaleString() ?? "—"}</td>
            <td>{guild.country_name || guild.location_name || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export default Producers;
