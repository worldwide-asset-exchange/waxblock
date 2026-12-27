import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";

import config from "../../app/config";
import { useTranslation, numberLocale } from "../../app/i18n";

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
  const { t } = useTranslation();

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
    ? t("health.healthCheckFailed")
    : report?.status === "ok"
      ? t("health.healthy")
      : report
        ? t("common.unavailable")
        : t("health.checking");

  return (
    <section className="api-health-backend">
      <div className="api-health-backend-heading">
        <h2>
          {t("health.backendApi")} {number}
        </h2>
        <p
          role="status"
          className="api-health-status"
          data-health={report?.status ?? (isError ? "unavailable" : undefined)}
        >
          {status}
        </p>
        <span className="api-health-url">{endpoint}</span>
      </div>
      {report && <HealthDetails report={report} />}
    </section>
  );
}

export default function ApiHealth() {
  const { t } = useTranslation();

  const { urls } = config.api;

  return (
    <div className="mid_sec api-health">
      <Helmet>
        <title>{t("health.apiHealthWaxExplorer")}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <section className="form_sec full">
        <h1>{t("health.apiHealth")}</h1>
        {urls.length ? (
          <div className="api-health-grid">
            {urls.map((endpoint, index) => (
              <BackendHealth
                key={endpoint}
                endpoint={endpoint}
                number={index + 1}
              />
            ))}
          </div>
        ) : (
          <p>{t("health.noBackendApisAreConfiguredForThis")}</p>
        )}
      </section>
    </div>
  );
}

function HealthDetails({ report }: { report: HealthReport }) {
  const { t } = useTranslation();

  return (
    <dl>
      <dt>{t("common.network")}</dt>
      <dd>{report.network}</dd>
      <dt>{t("health.version")}</dt>
      <dd>{report.version}</dd>
      <dt>{t("health.revision")}</dt>
      <dd>
        {typeof report.commit === "string" ? (
          <code>{report.commit}</code>
        ) : (
          t("common.unknown")
        )}
      </dd>
      <dt>{t("health.chainRpc")}</dt>
      <dd>{report.chain.ok ? t("health.healthy") : t("health.unhealthy")}</dd>
      {typeof report.chain.head_block_num === "number" && (
        <>
          <dt>{t("health.headBlock")}</dt>
          <dd>{report.chain.head_block_num.toLocaleString(numberLocale)}</dd>
        </>
      )}
      {typeof report.chain.head_block_age_seconds === "number" && (
        <>
          <dt>{t("health.headBlockAge")}</dt>
          <dd>{report.chain.head_block_age_seconds} s</dd>
        </>
      )}
      {typeof report.chain.latency_ms === "number" && (
        <>
          <dt>{t("health.rpcLatency")}</dt>
          <dd>{report.chain.latency_ms} ms</dd>
        </>
      )}
      <dt>{t("health.producersCache")}</dt>
      <dd>{report.caches.producers ? t("health.ready") : t("health.empty")}</dd>
      {report.network === "mainnet" && (
        <>
          <dt>{t("health.tokensCache")}</dt>
          <dd>
            {report.caches.tokens ? t("health.ready") : t("health.empty")}
          </dd>
        </>
      )}
    </dl>
  );
}
