import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Undo2,
  Wallet,
} from "lucide-react";
import { use, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../app/config";
import { WalletContext } from "../../app/contexts/wallet-context";
import useTokenLogos from "../../app/hooks/useTokenLogos";
import { useTranslation } from "../../app/i18n";
import ApiManager from "../../app/services/apiManager";
import { formatTimestamp } from "../../app/utilities/date";
import type { MarketToken } from "../tokens/market";
import { accountError } from "../wallet/use-wallet-form";
import { pricesFor, summarize } from "./balances";
import Holdings from "./holdings";
import { loadAccount } from "./load-account";
import {
  newAccountNames,
  portfolioKey,
  usePortfolio,
  type PortfolioState,
} from "./use-portfolio";

import "./portfolio.css";

const focusOnMount = (element: HTMLElement | null) => element?.focus();

export default function Portfolio() {
  return <PortfolioList key={portfolioKey()} />;
}

function PortfolioList() {
  const { t } = useTranslation();
  const portfolio = usePortfolio();
  const { accounts, hidden, togglePrivacy, removed, undo, storageError } =
    portfolio;
  const [adding, setAdding] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAdd = () => requestAnimationFrame(() => addRef.current?.focus());
  const network =
    config.network_type === "mainnet"
      ? t("navigation.waxMainnet")
      : config.network_type === "testnet"
        ? t("navigation.waxTestnet")
        : t("navigation.localTestnet");
  const privacyText = t(hidden ? "portfolio.show" : "portfolio.hide");
  const empty = accounts.length === 0;

  return (
    <div className="cont_sec portfolio">
      <Helmet>
        <title>{t("portfolio.pageTitle")}</title>
      </Helmet>
      <div className="portfolio-heading">
        <div>
          <h1>{t("portfolio.title")}</h1>
          <p>{t("portfolio.description", { network })}</p>
        </div>
        <div className="portfolio-controls">
          <ImportAccounts portfolio={portfolio} />
          {!empty && (
            <>
              <button
                type="button"
                onClick={togglePrivacy}
                aria-label={privacyText}
                title={privacyText}
              >
                {hidden ? (
                  <Eye size={17} aria-hidden />
                ) : (
                  <EyeOff size={17} aria-hidden />
                )}
                <span className="privacy-text">{privacyText}</span>
              </button>
              <button
                type="button"
                ref={addRef}
                className="primary"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
              >
                {!adding && <Plus size={17} aria-hidden />}
                {adding ? t("common.cancel") : t("navigation.addAccount")}
              </button>
            </>
          )}
        </div>
      </div>
      {storageError && <p role="alert">{t("portfolio.storageError")}</p>}
      {removed && (
        <div key={removed.name} className="portfolio-notice" role="status">
          {t("portfolio.removed", { name: removed.name })}
          <button
            type="button"
            ref={focusOnMount}
            onClick={() => {
              undo();
              focusAdd();
            }}
          >
            <Undo2 size={15} aria-hidden />
            {t("portfolio.undo")}
          </button>
        </div>
      )}
      {empty && <p className="portfolio-empty">{t("portfolio.empty")}</p>}
      {(adding || empty) && (
        <AddAccounts
          portfolio={portfolio}
          onClose={() => {
            setAdding(false);
            focusAdd();
          }}
        />
      )}
      {!empty &&
        (config.network_type === "mainnet" ? (
          <MainnetOverview portfolio={portfolio} />
        ) : (
          <Overview portfolio={portfolio} />
        ))}
    </div>
  );
}

function ImportAccounts({ portfolio }: { portfolio: PortfolioState }) {
  const { t } = useTranslation();
  const importedRef = useRef<HTMLSpanElement>(null);
  const wallet = use(WalletContext);
  const kit = wallet?.sessionKit;
  const session = wallet?.session;
  const chainId = config.chain_id;
  const activeChain = session?.chain?.id ?? session?.chain;
  const active =
    activeChain?.toString() === chainId ? session.actor.toString() : "";
  const saved = useQuery({
    queryKey: ["wallet-session-names", chainId, active],
    enabled: !!kit && !wallet.restoringSession,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
    queryFn: async () => {
      const sessions = await kit.getSessions();
      return sessions
        .filter(
          (item) => item?.chain?.toString() === chainId && item.actor != null,
        )
        .map((item) => item.actor.toString());
    },
  });
  if (wallet?.restoringSession) return null;
  if (saved.isError)
    return (
      <div className="portfolio-controls">
        <span role="alert">{t("portfolio.importError")}</span>
        <button type="button" onClick={() => void saved.refetch()}>
          {t("common.retry")}
        </button>
      </div>
    );
  const connected = newAccountNames([], [active, ...(saved.data ?? [])]);
  if (!connected.length || saved.isLoading) return null;
  const fresh = newAccountNames(portfolio.accounts, connected);
  if (!fresh.length)
    return (
      <span
        role="status"
        className="portfolio-imported"
        ref={importedRef}
        tabIndex={-1}
      >
        <Check size={16} aria-hidden />
        {t("portfolio.imported")}
      </span>
    );
  return (
    <button
      className="portfolio-import"
      type="button"
      disabled={saved.isFetching}
      onClick={() => {
        portfolio.add(fresh);
        requestAnimationFrame(() => importedRef.current?.focus());
      }}
    >
      <Wallet size={16} aria-hidden />
      {t("portfolio.import", { count: fresh.length })}
    </button>
  );
}

function AddAccounts({
  portfolio,
  onClose,
}: {
  portfolio: PortfolioState;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState("");
  const { accounts, add } = portfolio;
  return (
    <form
      className="portfolio-add"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem(
          "accounts",
        ) as HTMLTextAreaElement;
        const names = [
          ...new Set(
            field.value
              .toLowerCase()
              .split(/[,\n]+/)
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        ];
        const invalid = names.filter((name) => accountError(name));
        if (invalid.length) {
          setError(t("portfolio.invalid", { names: invalid.join(", ") }));
        } else if (!names.length) {
          setError(t("wallet.enterAnAccountName"));
        } else if (!add(names)) {
          setError(t("portfolio.duplicate"));
        } else {
          onClose();
          return;
        }
        field.focus();
      }}
    >
      <label htmlFor="portfolio-account">{t("portfolio.names")}</label>
      <div className="portfolio-controls">
        <textarea
          id="portfolio-account"
          name="accounts"
          rows={2}
          ref={accounts.length ? focusOnMount : null}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? "portfolio-error" : "portfolio-hint"}
          onChange={() => setError("")}
        />
        <button type="submit" className="primary">
          {t("portfolio.add")}
        </button>
      </div>
      <p id="portfolio-hint">{t("portfolio.hint")}</p>
      {error && (
        <p id="portfolio-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function MainnetOverview({ portfolio }: { portfolio: PortfolioState }) {
  const wallet = use(WalletContext);
  const markets = useQuery({
    queryKey: ["tokens"],
    queryFn: () => ApiManager.getTokens() as Promise<MarketToken[]>,
    staleTime: 60_000,
  });
  const getLogos = useTokenLogos();
  const prices = useMemo(
    () =>
      pricesFor(
        !markets.isError && Array.isArray(markets.data) ? markets.data : [],
        wallet?.tokenPrice,
      ),
    [markets.data, markets.isError, wallet?.tokenPrice],
  );
  const failed =
    markets.isError || (markets.isSuccess && !Array.isArray(markets.data));
  return (
    <Overview
      portfolio={portfolio}
      getLogos={getLogos}
      prices={prices}
      priceError={failed}
      loadingPrices={markets.isLoading}
      fetchingPrices={markets.isFetching}
    />
  );
}

function Overview({
  portfolio,
  prices = new Map(),
  getLogos,
  priceError,
  loadingPrices,
  fetchingPrices,
}: {
  portfolio: PortfolioState;
  prices?: Map<string, number>;
  getLogos?: ReturnType<typeof useTokenLogos>;
  priceError?: boolean;
  loadingPrices?: boolean;
  fetchingPrices?: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const queries = useQueries({
    queries: portfolio.accounts.map(({ name }) => ({
      queryKey: ["portfolio", config.network_type, config.chain_id, name],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        loadAccount(name, signal),
      staleTime: 30_000,
    })),
  });
  const loaded = queries.flatMap((query) =>
    query.data && !query.isError ? [query.data] : [],
  );
  const summary = summarize(loaded, prices);
  const rows = portfolio.accounts.map((entry, index) => {
    const query = queries[index];
    const data = query.isError ? undefined : query.data;
    return {
      entry,
      summary: data ? summarize([data], prices) : undefined,
      failed: query.isError,
      fetching: query.isFetching,
      retry: query.refetch,
      missingTokens: data?.missingTokens,
      missingStake: data?.missingStake,
    };
  });
  const partial =
    loaded.length < queries.length ||
    loaded.some((account) => account.missingTokens || account.missingStake);
  const fetching = queries.some((query) => query.isFetching) || fetchingPrices;
  const updated = queries.reduce(
    (oldest, query) =>
      query.isSuccess ? Math.min(oldest, query.dataUpdatedAt) : oldest,
    Infinity,
  );
  const refresh = () => {
    void client.invalidateQueries({
      queryKey: ["portfolio", config.network_type, config.chain_id],
    });
    if (config.network_type === "mainnet") {
      void client.invalidateQueries({ queryKey: ["tokens"], exact: true });
      void client.invalidateQueries({ queryKey: ["token_price"] });
    }
  };
  return (
    <>
      <div className="portfolio-status">
        <span role="status">
          {t("portfolio.loaded", {
            loaded: loaded.length,
            total: queries.length,
          })}
        </span>
        {Number.isFinite(updated) && (
          <time
            dateTime={new Date(updated).toISOString()}
            title={formatTimestamp(updated, "PP pp")}
          >
            {t("portfolio.updated", { time: formatTimestamp(updated, "pp") })}
          </time>
        )}
        <button type="button" disabled={fetching} onClick={refresh}>
          <RefreshCw size={15} aria-hidden />
          {fetching ? t("namebids.refreshing") : t("common.refresh")}
        </button>
      </div>
      <div role="status">
        {partial && loaded.length > 0 && (
          <p className="portfolio-warning">{t("portfolio.partial")}</p>
        )}
        {loadingPrices && <p>{t("portfolio.loadingPrices")}</p>}
        {priceError && (
          <p className="portfolio-warning">{t("portfolio.priceError")}</p>
        )}
        {config.network_type === "localnet" &&
          !Object.keys(config.endpoints.historyV2).length && (
            <p>{t("portfolio.noHistory")}</p>
          )}
      </div>
      <Holdings
        portfolio={portfolio}
        summary={loaded.length ? summary : undefined}
        rows={rows}
        getLogos={getLogos}
      />
    </>
  );
}
