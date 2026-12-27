import { use, useState } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../../../app/config";
import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import { tokenInputFormat } from "../../../../app/utilities/format";
import WalletInput from "../../components/wallet-input";
import WalletSuggestion from "../../components/wallet-suggestion";
import {
  useWalletForm,
  accountError,
  resourceErrors,
} from "../../use-wallet-form";

const Unstake = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;
  const { delband } = wallet.walletAccount;
  const sessionActor = session?.actor?.toString() ?? "";

  const [formData, setFormData] = useState({
    receiver: "",
    unstake_net_quantity: "0",
    unstake_cpu_quantity: "0",
  });
  const [showAutocompleteItems, setShowAutocompleteItems] = useState(false);

  const { field, onSubmit } = useWalletForm(
    {
      receiver: accountError(formData.receiver),
      ...resourceErrors(
        formData.unstake_cpu_quantity,
        formData.unstake_net_quantity,
      ),
    },
    () => {
      wallet.submitTransaction({
        type: "undelegatebw",
        actions: [
          {
            account: "eosio",
            name: "undelegatebw",
            data: {
              from: sessionActor,
              receiver: formData.receiver,
              unstake_cpu_quantity: `${tokenInputFormat(
                formData.unstake_cpu_quantity,
              )} ${config.token_symbol}`,
              unstake_net_quantity: `${tokenInputFormat(
                formData.unstake_net_quantity,
              )} ${config.token_symbol}`,
            },
          },
        ],
      });
    },
  );

  return (
    <>
      <Helmet>
        <title>{t("resources.unstakeWalletWaxExplorer")}</title>
      </Helmet>

      <form
        id="unstake"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <div
          className="field_row1 autocomplete"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setShowAutocompleteItems(false);
          }}
        >
          <WalletInput
            {...field("receiver")}
            label={t("resources.accountToUnstakeFrom")}
            required
            value={formData.receiver}
            onChange={(event) =>
              setFormData({
                ...formData,
                receiver: event.target.value.toLowerCase(),
              })
            }
            onBlur={() => {
              field("receiver").onBlur();
            }}
            onFocus={() => {
              setShowAutocompleteItems(true);
            }}
          />
          {showAutocompleteItems ? (
            <div
              className="autocomplete-items"
              style={{ maxHeight: "282px", overflowY: "scroll" }}
            >
              {delband?.rows?.map((row) => (
                <WalletSuggestion
                  key={String(row.to)}
                  onClick={() => {
                    setFormData({
                      ...formData,
                      receiver: String(row.to),
                      unstake_net_quantity: `${tokenInputFormat(
                        row.net_weight,
                      )}`,
                      unstake_cpu_quantity: `${tokenInputFormat(
                        row.cpu_weight,
                      )}`,
                    });
                    setShowAutocompleteItems(false);
                  }}
                >
                  {`${row.to} (CPU: ${row.cpu_weight} , NET: ${row.net_weight})`}
                </WalletSuggestion>
              ))}
            </div>
          ) : null}
        </div>
        <div className="field_row1">
          <WalletInput
            {...field("cpu")}
            label={t("resources.cpuToUnstake", { symbol: config.token_symbol })}
            inputMode="decimal"
            value={formData.unstake_cpu_quantity}
            onChange={(event) =>
              setFormData({
                ...formData,
                unstake_cpu_quantity: event.target.value,
              })
            }
          />
        </div>
        <div className="field_row1">
          <WalletInput
            {...field("net")}
            label={t("resources.netToUnstake", { symbol: config.token_symbol })}
            inputMode="decimal"
            value={formData.unstake_net_quantity}
            onChange={(event) =>
              setFormData({
                ...formData,
                unstake_net_quantity: event.target.value,
              })
            }
          />
        </div>
        <div className="field_row1">
          <input
            type="submit"
            value={`${
              Number(formData.unstake_cpu_quantity) > 0 ||
              Number(formData.unstake_net_quantity) > 0
                ? t("resources.unstakeAmount", {
                    cpu: formData.unstake_cpu_quantity || 0,
                    symbol: config.token_symbol,
                    net: formData.unstake_net_quantity || 0,
                  })
                : t("resources.unstake")
            }`}
          />
        </div>
      </form>
    </>
  );
};

export default Unstake;
