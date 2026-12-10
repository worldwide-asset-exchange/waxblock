import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import config from "../../app/config";
import "./api-health.css";

type HealthReport = {
  status: "ok" | "unavailable";
  network: string;
  version: string;
  commit?: string | null;
  chain: {
    ok: boolean;
    head_block_num?: number;
    head_block_age_seconds?: number | null;
    latency_ms?: number;
  };
  caches: { producers: boolean; tokens: boolean };
};

function BackendHealth({
  endpoint,
  number,
}: {
  endpoint: string;
  number: number;
}) {
  const url = `${endpoint.replace(/\/+$/, "")}${config.api.path}/health`;
  const { data, isError } = useQuery({
    queryKey: ["api-health", url, number],
    queryFn: async ({ signal }): Promise<HealthReport> => {
      const response = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      });
      if (response.status !== 200 && response.status !== 503) {
        throw new Error("Health check failed");
      }

      const report = (await response.json()) as HealthReport;
      if (
        report?.status !== (response.ok ? "ok" : "unavailable") ||
        typeof report.network !== "string" ||
        typeof report.version !== "string" ||
        typeof report.chain?.ok !== "boolean" ||
        typeof report.caches?.producers !== "boolean" ||
        typeof report.caches?.tokens !== "boolean"
      ) {
        throw new Error("Invalid health report");
      }
      return report;
    },
    refetchInterval: 30_000,
  });

  const report = isError ? undefined : data;
  const status = isError
    ? "Health check failed"
    : report?.status === "ok"
      ? "Healthy"
      : report
        ? "Unavailable"
        : "Checking…";

  return (
    <section className="api-health-backend">
      <div className="api-health-backend-heading">
        <h2>Backend API {number}</h2>
        <p
          role="status"
          className="api-health-status"
          data-health={report?.status ?? (isError ? "unavailable" : undefined)}
        >
          {status}
        </p>
        <span className="api-health-url">{endpoint}</span>
      </div>
      {report && (
        <dl>
          <dt>Network</dt>
          <dd>{report.network}</dd>
          <dt>Version</dt>
          <dd>{report.version}</dd>
          <dt>Revision</dt>
          <dd>
            {typeof report.commit === "string" ? (
              <code>{report.commit}</code>
            ) : (
              "Unknown"
            )}
          </dd>
          <dt>Chain RPC</dt>
          <dd>{report.chain.ok ? "Healthy" : "Unhealthy"}</dd>
          {typeof report.chain.head_block_num === "number" && (
            <>
              <dt>Head block</dt>
              <dd>{report.chain.head_block_num.toLocaleString()}</dd>
            </>
          )}
          {typeof report.chain.head_block_age_seconds === "number" && (
            <>
              <dt>Head block age</dt>
              <dd>{report.chain.head_block_age_seconds} s</dd>
            </>
          )}
          {typeof report.chain.latency_ms === "number" && (
            <>
              <dt>RPC latency</dt>
              <dd>{report.chain.latency_ms} ms</dd>
            </>
          )}
          <dt>Producers cache</dt>
          <dd>{report.caches.producers ? "Ready" : "Empty"}</dd>
          {report.network === "mainnet" && (
            <>
              <dt>Tokens cache</dt>
              <dd>{report.caches.tokens ? "Ready" : "Empty"}</dd>
            </>
          )}
        </dl>
      )}
    </section>
  );
}

export default function ApiHealth() {
  const { urls } = config.api;

  return (
    <div className="mid_sec api-health">
      <Helmet>
        <title>API Health | WAX Explorer</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <section className="form_sec full">
        <h1>API Health</h1>
        {urls.length ? (
          <div className="api-health-grid">
            {urls.map((endpoint, index) => (
              <BackendHealth
                key={`${index}:${endpoint}`}
                endpoint={endpoint}
                number={index + 1}
              />
            ))}
          </div>
        ) : (
          <p>No backend APIs are configured for this network.</p>
        )}
      </section>
    </div>
  );
}
