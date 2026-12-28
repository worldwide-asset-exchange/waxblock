import { use, useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { tokenFormat, tokenInputFormat } from "../../../app/utilities/format";
import WalletInput from "../components/wallet-input";
import {
  useWalletForm,
  accountError,
  resourceErrors,
} from "../use-wallet-form";

const PowerUp = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const [powupState, setPowupState] = useState(null);

  const sessionActor = session?.actor?.toString() ?? "";

  const [formData, setFormData] = useState({
    receiver: sessionActor,
    cpu_amount: "",
    net_amount: "",
  });

  useEffect(() => {
    BlockchainApiManager.getTableRows({
      code: "eosio",
      table: "powup.state",
      lower_bound: "",
      upper_bound: "",
      limit: 1,
    })
      .then((response) => {
        setPowupState(response?.rows?.[0] ?? null);
      })
      .catch(() => setPowupState(null));
  }, []);

  const priceIntegralDelta = function (
    state,
    start_utilization,
    end_utilization,
  ) {
    const coefficient =
      (parseFloat(state.max_price) - parseFloat(state.min_price)) /
      state.exponent;
    const start_u = start_utilization / state.weight;
    const end_u = end_utilization / state.weight;

    return (
      parseFloat(state.min_price) * end_u -
      parseFloat(state.min_price) * start_u +
      coefficient * Math.pow(end_u, state.exponent) -
      coefficient * Math.pow(start_u, state.exponent)
    );
  };

  const priceFunction = function (state, utilization) {
    let price = parseFloat(state.min_price);
    const new_exponent = state.exponent - 1.0;
    if (new_exponent <= 0.0) {
      return parseFloat(state.max_price);
    } else {
      price +=
        (parseFloat(state.max_price) - parseFloat(state.min_price)) *
        Math.pow(utilization / state.weight, new_exponent);
    }

    return price;
  };

  const calcPowerUpFee = useCallback(
    (state, utilization_increase) => {
      let fee = 0;
      let start_utilization = parseFloat(state.utilization);
      const end_utilization =
        parseFloat(state.utilization) + parseFloat(utilization_increase);

      if (start_utilization < state.adjusted_utilization) {
        fee +=
          (priceFunction(state, state.adjusted_utilization) *
            Math.min(
              utilization_increase,
              state.adjusted_utilization - start_utilization,
            )) /
          state.weight;
        start_utilization = state.adjusted_utilization;
      }

      if (start_utilization < end_utilization) {
        fee += priceIntegralDelta(state, start_utilization, end_utilization);
      }

      if (powupState && fee > 0 && fee < powupState.min_powerup_fee) {
        fee = powupState.min_powerup_fee;
      }

      return fee;
    },
    [powupState],
  );

  const powerUpFees = useMemo(() => {
    if (
      !powupState?.cpu?.weight ||
      !powupState?.net?.weight ||
      !powupState.powerup_days
    ) {
      return {
        cpu_fee: 0,
        net_fee: 0,
        fee: 0,
        days: undefined,
        max_payment: 0,
        cpu_frac: 0,
        net_frac: 0,
      };
    }

    const powerup_frac = 1000000000000000;

    const cpu_fee = Number(
      calcPowerUpFee(
        powupState.cpu,
        Number(formData.cpu_amount) * Math.pow(10, config.token_precision),
      ),
    ).toFixed(config.token_precision);

    const net_fee = Number(
      calcPowerUpFee(
        powupState.net,
        Number(formData.net_amount) * Math.pow(10, config.token_precision),
      ),
    ).toFixed(config.token_precision);

    const fee = (parseFloat(cpu_fee) + parseFloat(net_fee)).toFixed(
      config.token_precision,
    );

    const cpu_frac = Math.round(
      (Number(formData.cpu_amount) *
        Math.pow(10, config.token_precision) *
        powerup_frac) /
        powupState.cpu.weight,
    );
    const net_frac = Math.round(
      (Number(formData.net_amount) *
        Math.pow(10, config.token_precision) *
        powerup_frac) /
        powupState.net.weight,
    );

    const max_payment = parseFloat(fee) + (parseFloat(fee) * 50) / 100;

    return {
      cpu_fee,
      net_fee,
      fee,
      days: powupState.powerup_days,
      max_payment,
      cpu_frac,
      net_frac,
    };
  }, [calcPowerUpFee, formData.cpu_amount, formData.net_amount, powupState]);

  const { field, onSubmit } = useWalletForm(
    {
      receiver: accountError(formData.receiver),
      ...resourceErrors(formData.cpu_amount, formData.net_amount),
      quote:
        powerUpFees.days && Number(powerUpFees.fee) > 0
          ? undefined
          : t("powerup.enterAnAmountThatProducesAValid"),
    },
    () => {
      wallet.submitTransaction({
        type: "powerup",
        actions: [
          {
            account: "eosio",
            name: "powerup",
            data: {
              payer: sessionActor,
              receiver: formData.receiver,
              days: powerUpFees.days,
              cpu_frac: powerUpFees.cpu_frac,
              net_frac: powerUpFees.net_frac,
              max_payment: `${tokenInputFormat(powerUpFees.max_payment)} ${
                config.token_symbol
              }`,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>{t("powerup.powerupWalletWaxExplorer")}</title>
      </Helmet>

      <div className="form_box active">
        <h1 className="page-heading">{t("common.powerup")}</h1>
        <form noValidate onSubmit={onSubmit}>
          <div className="field_row1">
            <WalletInput
              {...field("receiver")}
              label={t("powerup.powerupReceiver")}
              required
              value={formData.receiver}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  receiver: event.target.value.toLowerCase(),
                })
              }
            />
          </div>
          <div className="field_row1 short_space">
            <WalletInput
              {...field("cpu")}
              label={t("powerup.cpuToRent", { symbol: config.token_symbol })}
              inputMode="decimal"
              value={formData.cpu_amount}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  cpu_amount: event.target.value,
                })
              }
              placeholder={t("powerup.amountInToRent", {
                symbol: config.token_symbol,
              })}
            />
          </div>

          <div className="field_row1 short_space">
            <WalletInput
              {...field("net")}
              label={t("powerup.netToRent", { symbol: config.token_symbol })}
              inputMode="decimal"
              value={formData.net_amount}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  net_amount: event.target.value,
                })
              }
              placeholder={t("powerup.amountInToRent", {
                symbol: config.token_symbol,
              })}
            />
          </div>

          <p>
            {powerUpFees.days
              ? t("powerup.feeEstimate", {
                  fee: tokenFormat(powerUpFees.fee),
                  symbol: config.token_symbol,
                  maximum: tokenFormat(powerUpFees.max_payment),
                })
              : t("powerup.powerupPricingUnavailable")}
          </p>
          {field("quote").error && (
            <p
              id="wallet-quote"
              tabIndex={-1}
              className="wallet-error"
              role="alert"
            >
              {field("quote").error}
            </p>
          )}
          <br />

          <div className="field_row1">
            <input
              type="submit"
              value={
                powerUpFees.days
                  ? t("powerup.powerUpDays", {
                      count: Number(powerUpFees.days),
                    })
                  : t("common.powerup")
              }
              disabled={!powerUpFees.days}
            />
          </div>
        </form>
      </div>
    </>
  );
};

export default PowerUp;
