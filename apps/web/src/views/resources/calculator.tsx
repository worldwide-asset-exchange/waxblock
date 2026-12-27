import { useQuery } from "@tanstack/react-query";
import { use, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";

import Icon from "../../app/components/ui/Icon";
import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import { useRamMarket } from "../../app/hooks/useRamMarket";
import { numberFormatter, numberLocale, useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { numberFormat } from "../../app/utilities/format";
import {
  estimateLimit,
  parseAmount,
  quoteRam,
  readMarket,
  type ResourceAccount,
  type Unit,
} from "./estimates";

import "./calculator.css";

const percent = numberFormatter({ style: "percent", maximumFractionDigits: 2 });
const spotPrice = numberFormatter({ maximumSignificantDigits: 8 });

export default function ResourceCalculator() {
  const { t } = useTranslation();
  const { networkEndpoints } = use(WalletContext);
  const endpoint = networkEndpoints.rpcEndpoint || config.endpoints.default;
  const ram = useRamMarket(endpoint, true);
  const account = useQuery<ResourceAccount>({
    queryKey: ["resource-limits", config.chain_id, endpoint],
    queryFn: ({ signal }) =>
      BlockchainApiManager.getAccount("eosio.reserv", signal),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  return (
    <div className="mid_sec resource-calculator">
      <Helmet>
        <title>{t("calculator.pageTitle")}</title>
      </Helmet>
      <div className="form_sec full">
        <div className="calculator-heading">
          <h1>{t("calculator.title")}</h1>
          <span>{t("calculator.readOnly")}</span>
          <button
            type="button"
            disabled={ram.isFetching || account.isFetching}
            onClick={() => {
              void ram.refetch();
              void account.refetch();
            }}
          >
            <Icon name="refresh" /> {t("common.refresh")}
          </button>
        </div>
        <div className="calculator-grid">
          <RamEstimate
            market={
              ram.isError || ram.isPaused
                ? null
                : readMarket(ram.data?.rows?.[0])
            }
            loading={ram.isLoading}
          />
          <StakeEstimate
            account={
              account.isError || account.isPaused ? undefined : account.data
            }
            loading={account.isLoading}
          />
        </div>
      </div>
    </div>
  );
}

function ramResult(
  market: ReturnType<typeof readMarket>,
  input: string,
  unit: Unit,
) {
  const amount = parseAmount(input, unit);
  if (!amount) {
    return {
      quote: null,
      error:
        unit === "token" ? "calculator.invalidToken" : "calculator.invalidSize",
    } as const;
  }
  if (!market) return { quote: null, error: null };
  const quote = quoteRam(market, amount, unit);
  if (!quote) {
    return {
      quote: null,
      error:
        unit === "token"
          ? "calculator.invalidBudget"
          : "calculator.aboveMaximum",
    } as const;
  }
  return { quote, error: null };
}

function RamEstimate({
  market,
  loading,
}: {
  market: ReturnType<typeof readMarket>;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState("1");
  const [unit, setUnit] = useState<Unit>("KiB");
  const { token_symbol: symbol, token_precision: precision } = config;
  const { quote, error } = ramResult(market, input, unit);
  const rate = percent.format(0.005);
  const units = [
    ["bytes", t("common.bytes")],
    ["KiB", "KiB"],
    ["MiB", "MiB"],
    ["token", symbol],
  ] as const;
  return (
    <section className="form_box active">
      <h2>{t("calculator.ram")}</h2>
      <div className="calculator-summary">
        {loading ? (
          t("calculator.loading")
        ) : market ? (
          <>
            {t("calculator.spot")}{" "}
            <strong>
              {spotPrice.format(
                (Number(market.tokens) * 1024) /
                  Number(market.bytes) /
                  10 ** precision,
              )}{" "}
              {symbol}/KiB
            </strong>
          </>
        ) : (
          t("ram.ramPriceUnavailable")
        )}
      </div>
      <label htmlFor="ram-amount">
        {t("calculator.sizeOrBudget", { symbol })}
      </label>
      <div className="calculator-input">
        <input
          type="text"
          id="ram-amount"
          inputMode="decimal"
          value={input}
          aria-invalid={!!error}
          aria-describedby="ram-result"
          onChange={(event) => setInput(event.target.value)}
        />
        <div role="group" aria-label={t("calculator.unit")}>
          {units.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={unit === key}
              onClick={() => setUnit(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div id="ram-result" role="status">
        {error && (
          <div className="calculator-error">
            {t(error, { symbol, precision })}
          </div>
        )}
        {quote && <RamBreakdown quote={quote} rate={rate} />}
      </div>
      <div className="calculator-note">
        {t("calculator.ramNote", { bytes: numberFormat(1024), rate })}
      </div>
    </section>
  );
}

function RamBreakdown({
  quote,
  rate,
}: {
  quote: NonNullable<ReturnType<typeof quoteRam>>;
  rate: string;
}) {
  const { t } = useTranslation();
  const { token_precision: precision, token_symbol: symbol } = config;
  const formatter = useMemo(
    () =>
      numberFormatter({
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      }),
    [precision],
  );
  const formatTokens = (units: bigint) =>
    `${formatter.format(`${units}e-${precision}` as `${number}`)} ${symbol}`;
  return (
    <dl>
      <dt>{t("calculator.cost")}</dt>
      <dd>{formatTokens(quote.payment)}</dd>
      <dt>{t("calculator.size")}</dt>
      <dd>
        {t("ram.bytes", {
          bytes: quote.bytes.toLocaleString(numberLocale),
        })}{" "}
        {quote.sale === undefined && (
          <span>({numberFormat(Number(quote.bytes) / 1024)} KiB)</span>
        )}
      </dd>
      <dt>{t("calculator.fee", { rate })}</dt>
      <dd>{formatTokens(quote.fee)}</dd>
      <dt>{t("calculator.impact")}</dt>
      <dd>
        {quote.impact < 0.0001
          ? "<" + percent.format(0.0001)
          : percent.format(quote.impact)}
      </dd>
      {quote.sale !== undefined && (
        <>
          <dt>{t("calculator.sale")}</dt>
          <dd>
            {quote.sale ? formatTokens(quote.sale) : t("common.unavailable")}
          </dd>
        </>
      )}
    </dl>
  );
}

function StakeEstimate({
  account,
  loading,
}: {
  account?: ResourceAccount;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState("10");
  const { token_symbol: symbol, token_precision: precision } = config;
  const stake = parseAmount(input, "token");
  const cpu = stake && estimateLimit(account, "cpu", stake);
  const net = stake && estimateLimit(account, "net", stake);

  return (
    <section className="form_box active">
      <h2>{t("calculator.stake")}</h2>
      <div className="calculator-summary">{t("calculator.compare")}</div>
      <label htmlFor="resource-stake">
        {t("calculator.stakeAmount", { symbol })}
      </label>
      <input
        type="text"
        id="resource-stake"
        inputMode="decimal"
        value={input}
        aria-invalid={!stake}
        aria-describedby="stake-result"
        onChange={(event) => setInput(event.target.value)}
      />
      <div id="stake-result" role="status">
        {!stake ? (
          <div className="calculator-error">
            {t("calculator.invalidToken", { symbol, precision })}
          </div>
        ) : loading ? (
          t("calculator.loading")
        ) : (
          <>
            <dl>
              <dt>{t("calculator.cpu")}</dt>
              <dd>
                {cpu == null
                  ? t("common.unavailable")
                  : `${numberFormat(Number(cpu) / 1000)} ms`}
              </dd>
              <dt>{t("calculator.net")}</dt>
              <dd>
                {net == null
                  ? t("common.unavailable")
                  : `${numberFormat(Number(net) / 1024)} KiB`}
              </dd>
            </dl>
            {(cpu == null || net == null) && (
              <div className="calculator-note">
                {t("calculator.missingLimits")}
              </div>
            )}
          </>
        )}
      </div>
      <div className="calculator-note">{t("calculator.stakeNote")}</div>
    </section>
  );
}
