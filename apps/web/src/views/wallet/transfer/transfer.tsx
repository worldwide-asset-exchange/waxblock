import { useQuery } from "@tanstack/react-query";
import { use, useEffect, useState, type FormEvent } from "react";
import { Helmet } from "react-helmet-async";
import { useSearchParams } from "react-router";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { translate, useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { tokenInputFormat } from "../../../app/utilities/format";
import type { TokenBalance } from "../../../app/utilities/tokens";
import { getPrecision } from "../../../app/utilities/utility";
import { accountError } from "../use-wallet-form";
import TokenSelect from "./token-select";

import "./transfer.css";

type TransferForm = {
  from?: string;
  to: string;
  quantity: string;
  memo: string;
  custom: boolean;
  symbol: string;
  contract: string;
};
type FieldProps = {
  form: TransferForm;
  setForm: React.Dispatch<React.SetStateAction<TransferForm>>;
  touched: Record<string, boolean>;
  setTouched: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  error: (field: string) => string | undefined;
};
const Transfer = () => {
  const { t } = useTranslation();

  const { session, refresh, submitTransaction, transactionPending } =
    use(WalletContext);
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState<TransferForm>({
    from: undefined,
    to: "",
    quantity: "",
    memo: "",
    custom: false,
    symbol: searchParams.get("symbol") || "",
    contract: searchParams.get("contract") || "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [balanceResult, setBalanceResult] = useState<{
    from: string;
    refresh: typeof refresh;
    balances: TokenBalance[];
    error: boolean;
  } | null>(null);
  const from = form.from ?? session?.actor?.toString() ?? "";
  const account = from.trim();
  const currentBalances =
    balanceResult?.from === account && balanceResult?.refresh === refresh;
  const balances = currentBalances ? balanceResult.balances : [];
  const loading = Boolean(account) && !currentBalances;
  const balanceError = currentBalances && balanceResult.error;

  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      BlockchainApiManager.getBalances(account).then(
        (response) => {
          if (!cancelled)
            setBalanceResult({
              from: account,
              refresh,
              balances: response?.balances ?? [],
              error: false,
            });
        },
        () => {
          if (!cancelled)
            setBalanceResult({
              from: account,
              refresh,
              balances: [],
              error: true,
            });
        },
      );
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [account, refresh]);

  const {
    contract,
    symbol,
    selectedBalance,
    decimals,
    tokens,
    checkingToken,
    statsError,
  } = useTransferToken({ balances, form, loading });
  const { errors, quantity } = validateTransfer({
    account,
    form,
    contract,
    symbol,
    loading,
    checkingToken,
    statsError,
    selectedBalance,
    decimals,
  });
  const error = (field: string) =>
    submitted || touched[field] ? errors[field] : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (transactionPending) return;
    setSubmitted(true);
    if (Object.keys(errors).length) {
      const firstField = ["from", "to", "quantity", "token"].find(
        (field) => errors[field],
      );
      event.currentTarget
        .querySelector<HTMLElement>(`#transfer-${firstField}`)
        ?.focus();
      return;
    }
    submitTransaction({
      type: "transfer",
      account: { account: null, permission: "active" },
      actions: [
        {
          account: contract,
          name: "transfer",
          data: {
            from: account,
            to: form.to.trim(),
            quantity: `${tokenInputFormat(form.quantity, decimals)} ${symbol}`,
            memo: form.memo,
          },
        },
      ],
    });
  };

  return (
    <>
      <Helmet>
        <title>{t("transfer.transferTokensWalletWaxExplorer")}</title>
      </Helmet>
      <div className="form_box tranfer_form transfer-form active">
        <h1 className="page-heading">{t("transfer.transferTokens")}</h1>
        <form noValidate onSubmit={handleSubmit}>
          <TransferAccounts
            from={from}
            form={form}
            error={error}
            setTouched={setTouched}
            touched={touched}
            setForm={setForm}
          />
          <TransferAmount
            form={form}
            error={error}
            setTouched={setTouched}
            touched={touched}
            setForm={setForm}
            selectedBalance={selectedBalance}
            loading={loading}
            balanceError={balanceError}
            symbol={symbol}
            contract={contract}
            tokens={tokens}
          />
          <CustomTokenFields
            form={form}
            error={error}
            setTouched={setTouched}
            touched={touched}
            setForm={setForm}
          />
          <div className="field_row1">
            <label htmlFor="transfer-memo">{t("transfer.memoOptional")}</label>
            <textarea
              id="transfer-memo"
              placeholder={t("common.memo")}
              value={form.memo}
              onChange={(event) =>
                setForm({ ...form, memo: event.target.value })
              }
            />
          </div>
          <div className="field_row1">
            <input
              type="submit"
              disabled={transactionPending}
              onMouseDown={(event) => {
                // Blur errors can move the button before mouseup. Let submit focus the first invalid field.
                if (Object.keys(errors).length) event.preventDefault();
              }}
              value={
                transactionPending
                  ? t("transfer.transactionPending")
                  : quantity > 0 && symbol
                    ? t("transfer.transfer", { amount: form.quantity, symbol })
                    : t("common.transfer")
              }
            />
          </div>
        </form>
      </div>
    </>
  );
};

export default Transfer;

function TransferAccounts({
  from,
  form,
  error,
  setTouched,
  touched,
  setForm,
}: FieldProps & { from: string }) {
  const { t } = useTranslation();

  return (
    <div className="field_row">
      {(["from", "to"] as const).map((field) => (
        <div className="field_col" key={field}>
          <label htmlFor={`transfer-${field}`}>
            {field === "from" ? t("common.fromLabel") : t("common.toLabel")}
          </label>
          <input
            id={`transfer-${field}`}
            type="text"
            placeholder={
              field === "from" ? t("common.fromLabel") : t("common.toLabel")
            }
            value={field === "from" ? from : form.to}
            required
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(error(field))}
            aria-describedby={
              error(field) ? `transfer-${field}-error` : undefined
            }
            onBlur={() => setTouched({ ...touched, [field]: true })}
            onChange={(event) =>
              setForm({
                ...form,
                [field]: event.target.value.toLowerCase(),
              })
            }
          />
          {error(field) && (
            <p
              id={`transfer-${field}-error`}
              className="transfer-error"
              role="alert"
            >
              {error(field)}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function TransferAmount({
  form,
  error,
  setTouched,
  touched,
  setForm,
  selectedBalance,
  loading,
  balanceError,
  symbol,
  contract,
  tokens,
}: FieldProps &
  Pick<
    ReturnType<typeof useTransferToken>,
    "selectedBalance" | "contract" | "symbol" | "tokens"
  > & { loading: boolean; balanceError: boolean }) {
  const { t } = useTranslation();

  return (
    <div className="field_row transfer-amount-row">
      <div className="field_col">
        <label htmlFor="transfer-quantity">{t("transfer.quantity")}</label>
        <div className="transfer-quantity-control">
          <input
            id="transfer-quantity"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={form.quantity}
            required
            aria-invalid={Boolean(error("quantity"))}
            aria-describedby={
              error("quantity") ? "transfer-quantity-error" : undefined
            }
            onBlur={() => setTouched({ ...touched, quantity: true })}
            onChange={(event) =>
              setForm({ ...form, quantity: event.target.value })
            }
          />
          <button
            type="button"
            className="transfer-max"
            disabled={!selectedBalance || loading}
            aria-description={t("transfer.useMaximumBalance")}
            onClick={() =>
              setForm({
                ...form,
                quantity: String(selectedBalance.amount),
              })
            }
          >
            {t("transfer.max")}
          </button>
        </div>
        {error("quantity") && (
          <p
            id="transfer-quantity-error"
            className="transfer-error"
            role="alert"
          >
            {error("quantity")}
          </p>
        )}
      </div>
      <div className="field_col">
        <div className="transfer-token-heading">
          <label id="transfer-token-label" htmlFor="transfer-token">
            {t("common.token")}
          </label>
          <span className="transfer-balance" aria-live="polite">
            {loading
              ? t("transfer.loadingBalance")
              : balanceError
                ? t("transfer.balanceUnavailable")
                : selectedBalance
                  ? t("transfer.balance", {
                      amount: selectedBalance.amount,
                      symbol,
                    })
                  : t("transfer.balanceUnavailableLabel")}
          </span>
        </div>
        <TokenSelect
          value={
            form.custom
              ? "custom"
              : contract && symbol
                ? `${contract}:${symbol}`
                : ""
          }
          tokens={tokens}
          invalid={Boolean(error("token"))}
          onValueChange={(value) => {
            const [contract = "", symbol = ""] =
              value === "custom" ? [] : value.split(":");
            setForm({
              ...form,
              custom: value === "custom",
              contract,
              symbol,
            });
          }}
        />
        {error("token") && (
          <p id="transfer-token-error" className="transfer-error" role="alert">
            {error("token")}
          </p>
        )}
      </div>
    </div>
  );
}

function CustomTokenFields({
  form,
  error,
  setTouched,
  touched,
  setForm,
}: FieldProps) {
  const { t } = useTranslation();

  return (
    <>
      {form.custom && (
        <div className="field_row">
          {(["symbol", "contract"] as const).map((field) => (
            <div className="field_col" key={field}>
              <label htmlFor={`transfer-${field}`}>
                {field === "symbol"
                  ? t("transfer.symbol")
                  : t("common.contract")}
              </label>
              <input
                id={`transfer-${field}`}
                type="text"
                placeholder={
                  field === "symbol"
                    ? t("transfer.symbolExample")
                    : t("transfer.contractExample")
                }
                value={form[field]}
                required
                spellCheck={false}
                aria-invalid={Boolean(error("token"))}
                aria-describedby={
                  error("token") ? "transfer-token-error" : undefined
                }
                onBlur={() => setTouched({ ...touched, token: true })}
                onChange={(event) =>
                  setForm({
                    ...form,
                    [field]:
                      field === "symbol"
                        ? event.target.value.toUpperCase()
                        : event.target.value.toLowerCase(),
                  })
                }
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function useTransferToken({
  balances,
  form,
  loading,
}: {
  balances: TokenBalance[];
  form: TransferForm;
  loading: boolean;
}) {
  const { contract, symbol, selectedBalance } = resolveToken({
    balances,
    form,
  });
  const {
    data: stats,
    isFetching: checkingToken,
    isError: statsError,
  } = useQuery({
    queryKey: ["transfer-token-stats", contract, symbol],
    queryFn: () =>
      BlockchainApiManager.getCurrencyStats({ code: contract, symbol }),
    enabled: Boolean(
      contract && symbol && !loading && selectedBalance?.decimals == null,
    ),
    retry: false,
  });
  // Always use loaded precision, never a decimals hint from the URL.
  const decimals =
    selectedBalance?.decimals ??
    (stats?.[symbol]?.supply ? getPrecision(stats[symbol].supply) : undefined);
  const tokens = balances
    .filter(
      (balance) => Number(balance.amount) > 0 || balance === selectedBalance,
    )
    .sort(
      (a, b) =>
        a.currency.localeCompare(b.currency) ||
        a.contract.localeCompare(b.contract),
    );
  if (
    !form.custom &&
    contract &&
    symbol &&
    !tokens.some(
      (token) => token.contract === contract && token.currency === symbol,
    )
  ) {
    tokens.push({ contract, currency: symbol, amount: 0 });
  }
  return {
    contract,
    symbol,
    selectedBalance,
    decimals,
    tokens,
    checkingToken,
    statsError,
  };
}

function validateTransfer({
  account,
  form,
  contract,
  symbol,
  loading,
  checkingToken,
  statsError,
  selectedBalance,
  decimals,
}: Omit<ReturnType<typeof useTransferToken>, "tokens"> & {
  account: string;
  form: TransferForm;
  loading: boolean;
}) {
  const errors: Record<string, string> = {};
  const senderError = account
    ? accountError(account)
    : translate("transfer.enterTheSenderAccount");
  const recipientError = form.to.trim()
    ? accountError(form.to.trim())
    : translate("transfer.enterTheRecipientAccount");
  if (senderError) errors.from = senderError;
  if (recipientError) errors.to = recipientError;
  if (!contract || !symbol)
    errors.token = form.custom
      ? translate("transfer.enterTheTokenSymbolAndContract")
      : translate("transfer.tokenRequired");
  else if (loading || checkingToken)
    errors.token = translate("transfer.waitForTheTokenDetailsToLoad");
  else if (
    (statsError && selectedBalance?.decimals == null) ||
    decimals === undefined
  )
    errors.token = translate("transfer.verificationFailed");
  const quantity = Number(form.quantity);
  if (!form.quantity.trim() || !Number.isFinite(quantity) || quantity <= 0)
    errors.quantity = translate("transfer.enterAQuantityGreaterThanZero");
  else if (!/^\d+(\.\d+)?$/.test(form.quantity))
    errors.quantity = translate("transfer.enterAValidTokenAmount");
  else if (
    decimals !== undefined &&
    (form.quantity.split(".")[1]?.length || 0) > Number(decimals)
  )
    errors.quantity = translate("transfer.decimalLimit", {
      count: Number(decimals),
    });
  else if (selectedBalance && quantity > Number(selectedBalance.amount))
    errors.quantity = translate("transfer.quantityExceedsYourAvailableBalance");
  return { errors, quantity };
}

function resolveToken({
  balances,
  form,
}: {
  balances: TokenBalance[];
  form: TransferForm;
}) {
  const defaultBalance =
    balances.find(
      (balance) =>
        balance.contract === "eosio.token" &&
        balance.currency === config.token_symbol,
    ) || balances[0];
  const contract = form.custom
    ? form.contract.trim()
    : form.contract || defaultBalance?.contract || "";
  const symbol = form.custom
    ? form.symbol.trim()
    : form.symbol || defaultBalance?.currency || "";
  const selectedBalance = balances.find(
    (balance) => balance.contract === contract && balance.currency === symbol,
  );
  return { contract, symbol, selectedBalance };
}
