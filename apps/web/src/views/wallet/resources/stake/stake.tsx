import { use, useState } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import { calculateBreakDown } from "../../../../app/utilities/account";
import { tokenInputFormat } from "../../../../app/utilities/format";
import WalletInput from "../../components/wallet-input";
import {
  useWalletForm,
  accountError,
  resourceErrors,
} from "../../use-wallet-form";

const Stake = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const { account, delband, userres } = wallet.walletAccount;

  const sessionActor = session?.actor?.toString() ?? "";

  const [formData, setFormData] = useState({
    receiver: sessionActor,
    stake_net_quantity: "0",
    stake_cpu_quantity: "0",
    transfer: false,
    stake_net_percentage: 0,
    stake_cpu_percentage: 0,
  });

  const breakdown = calculateBreakDown({ account, delband, userres });

  const calculatePercentageStake = (percentage, resource) => {
    let stake_cpu_quantity = "0";
    let stake_net_quantity = "0";
    let stake_cpu_percentage = formData.stake_cpu_percentage;
    let stake_net_percentage = formData.stake_net_percentage;
    switch (resource) {
      case "cpu":
        stake_cpu_percentage = percentage;
        if (stake_cpu_percentage + stake_net_percentage > 100) {
          stake_net_percentage = 100 - stake_cpu_percentage;
        }
        break;
      case "net":
        stake_net_percentage = percentage;
        if (stake_cpu_percentage + stake_net_percentage > 100) {
          stake_cpu_percentage = 100 - stake_net_percentage;
        }
        break;
      default:
        break;
    }
    stake_cpu_quantity = (
      (breakdown.liquidBalance * stake_cpu_percentage) /
      100
    ).toFixed(config.token_precision);
    stake_net_quantity = (
      (breakdown.liquidBalance * stake_net_percentage) /
      100
    ).toFixed(config.token_precision);

    setFormData((formData) => ({
      ...formData,
      stake_cpu_quantity: stake_cpu_quantity,
      stake_net_quantity: stake_net_quantity,
      stake_cpu_percentage: stake_cpu_percentage,
      stake_net_percentage: stake_net_percentage,
    }));
  };

  const { field, onSubmit } = useWalletForm(
    {
      receiver: accountError(formData.receiver),
      ...resourceErrors(
        formData.stake_cpu_quantity,
        formData.stake_net_quantity,
      ),
    },
    () => {
      wallet.submitTransaction({
        type: "delegatebw",
        actions: [
          {
            account: "eosio",
            name: "delegatebw",
            data: {
              from: sessionActor,
              receiver: formData.receiver,
              stake_cpu_quantity: `${tokenInputFormat(formData.stake_cpu_quantity)} ${
                config.token_symbol
              }`,
              stake_net_quantity: `${tokenInputFormat(formData.stake_net_quantity)} ${
                config.token_symbol
              }`,
              transfer: formData.transfer,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>{t("resources.stakeWalletWaxExplorer")}</title>
      </Helmet>
      <form
        id="stake"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <div className="field_row1">
          <WalletInput
            {...field("receiver")}
            label={t("resources.stakeReceiver")}
            required
            value={formData.receiver}
            onChange={(event) =>
              setFormData({
                ...formData,
                receiver: event.target.value.toLowerCase(),
                transfer: false,
              })
            }
          />
        </div>
        <div className="field_row1 short_space">
          <WalletInput
            {...field("cpu")}
            label={t("resources.cpuStake", { symbol: config.token_symbol })}
            inputMode="decimal"
            value={formData.stake_cpu_quantity}
            onChange={(event) => {
              setFormData({
                ...formData,
                stake_cpu_quantity: event.target.value,
                stake_cpu_percentage: 0,
              });
            }}
          />
        </div>
        <div className="field_row1">
          <input
            className="small_btn"
            type="button"
            value="25%"
            onClick={() => calculatePercentageStake(25, "cpu")}
          />
          <input
            className="small_btn"
            type="button"
            value="50%"
            onClick={() => calculatePercentageStake(50, "cpu")}
          />
          <input
            className="small_btn"
            type="button"
            value="75%"
            onClick={() => calculatePercentageStake(75, "cpu")}
          />
          <input
            className="small_btn"
            type="button"
            value="100%"
            onClick={() => calculatePercentageStake(100, "cpu")}
          />
        </div>

        <div className="field_row1 short_space">
          <WalletInput
            {...field("net")}
            label={t("resources.netStake", { symbol: config.token_symbol })}
            inputMode="decimal"
            value={formData.stake_net_quantity}
            onChange={(event) => {
              setFormData({
                ...formData,
                stake_net_quantity: event.target.value,
                stake_net_percentage: 0,
              });
            }}
          />
        </div>
        <div className="field_row1">
          <input
            className="small_btn"
            type="button"
            value="25%"
            onClick={() => calculatePercentageStake(25, "net")}
          />
          <input
            className="small_btn"
            type="button"
            value="50%"
            onClick={() => calculatePercentageStake(50, "net")}
          />
          <input
            className="small_btn"
            type="button"
            value="75%"
            onClick={() => calculatePercentageStake(75, "net")}
          />
          <input
            className="small_btn"
            type="button"
            value="100%"
            onClick={() => calculatePercentageStake(100, "net")}
          />
        </div>
        {formData.receiver && sessionActor !== formData.receiver ? (
          <div className="field_row1">
            <div className="wallet-ownership">
              <input
                type="checkbox"
                name="transfer"

                id="transfer-stake"
                onChange={(event) =>
                  setFormData({ ...formData, transfer: event.target.checked })
                }
                checked={formData.transfer}
              />
              <label htmlFor="transfer-stake" style={{ cursor: "pointer" }}>
                {t("resources.transferOwnershipOfThisStakeToThe")}
              </label>
            </div>
          </div>
        ) : null}

        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.stake_cpu_quantity) > 0 ||
              Number(formData.stake_net_quantity) > 0
                ? t("resources.stakeAmount", {
                    cpu: formData.stake_cpu_quantity || 0,
                    symbol: config.token_symbol,
                    net: formData.stake_net_quantity || 0,
                  })
                : t("resources.stake")
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Stake;
