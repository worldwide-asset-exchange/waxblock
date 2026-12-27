import { useQuery } from "@tanstack/react-query";

import { useTranslation } from "../../../../app/i18n";
import BlockchainApiManager from "../../../../app/services/blockchainApiManager";
import WalletSuggestion from "../../components/wallet-suggestion";
import Authorizations from "./authorizations";

const Actions = ({ formData, setFormData }) => {
  const { t } = useTranslation();

  const addAction = () => {
    const action = {
      rowId: crypto.randomUUID(),
      account: "",
      name: "",
      authorization: [
        { rowId: crypto.randomUUID(), actor: "", permission: "" },
      ],
      data: {},
    };
    setFormData((prev) => ({ ...prev, actions: [...prev.actions, action] }));
  };

  return (
    <>
      <div className="field_row1 action_block">
        {formData.actions.length === 0 ? (
          <span>{t("msig.noActionsFound")}</span>
        ) : null}
        {formData.actions.map((action, actionIndex) => (
          <ActionRow
            key={action.rowId}
            actionIndex={actionIndex}
            formData={formData}
            setFormData={setFormData}
          />
        ))}
        <input
          type="button"
          className="add_action"
          value={t("msig.addNewAction")}
          onClick={addAction}
        />
      </div>
    </>
  );
};

export default Actions;

function ActionDataFields({ action, updateData }) {
  const { t } = useTranslation();

  return (
    <div style={{ marginTop: "15px" }}>
      <span>{t("common.data")}</span>
      {Object.keys(action.data).map((key) => (
        <div className="field_row1" key={key}>
          <label htmlFor={`msig-${action.rowId}-data-${key}`}>{key}</label>
          <input
            id={`msig-${action.rowId}-data-${key}`}
            type="text"
            placeholder={
              action.data[key] == null ? t("msig.omitted") : undefined
            }
            value={
              action.data[key] == null
                ? ""
                : typeof action.data[key] === "object"
                  ? JSON.stringify(action.data[key])
                  : action.data[key]
            }
            onChange={(event) => {
              updateData({ ...action.data, [key]: event.target.value });
            }}
          />
        </div>
      ))}
    </div>
  );
}
function ActionRow({ actionIndex, formData, setFormData }) {
  const { t } = useTranslation();

  const action = formData.actions[actionIndex];
  const updateAction = (patch) =>
    setFormData((prev) => ({
      ...prev,
      actions: prev.actions.map((row) => {
        if (row.rowId !== action.rowId) return row;
        const next = { ...row, ...patch };
        if (next.account !== row.account || next.name !== row.name)
          delete next.actionStruct;
        return next;
      }),
    }));
  const account = action.account;
  const { data: contracts } = useQuery({
    queryKey: ["msigContracts", account],
    enabled: Boolean(
      action.showAutocompleteContracts && /^[a-z1-5.]{1,12}$/i.test(account),
    ),
    queryFn: () =>
      BlockchainApiManager.getTableByScope({
        code: "eosio",
        table: "userres",
        lower_bound: account,
        upper_bound: account.padEnd(12, "z"),
        limit: 10,
      }),
  });
  const { data: abi } = useQuery({
    queryKey: ["msigAbi", account],
    enabled: Boolean(action.showAutocompleteNames && account),
    queryFn: () => BlockchainApiManager.getAbi(account),
  });
  const selectName = (name: string) => {
    if (!name || !abi?.abi) return;

    const struct = abi.abi.structs.find((item) => item.name === name);
    if (!struct) return;

    const data = {};
    struct.fields.forEach((field) => {
      data[field.name] = "";
    });

    updateAction({ name, data, showAutocompleteNames: false });
  };

  return (
    <div className="action_row" style={{ display: "block" }}>
      <div
        className="field_row1 autocomplete"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            updateAction({
              showAutocompleteContracts: false,
            });
        }}
      >
        <label className="s_no">
          {t("msig.actionHeading", {
            number: actionIndex + 1,
            account: action.account,
            name: action.name,
          })}
          <input
            type="button"
            className="delete_act"
            value={t("common.delete")}
            onClick={() =>
              setFormData((prev) => ({
                ...prev,
                actions: prev.actions.filter(
                  (row) => row.rowId !== action.rowId,
                ),
              }))
            }
          />
        </label>
        <label htmlFor={`msig-${action.rowId}-contract`}>
          {t("common.contract")}
        </label>
        <input
          id={`msig-${action.rowId}-contract`}
          type="text"
          value={action.account}
          onChange={(event) => {
            updateAction({ account: event.target.value });
          }}
          onFocus={() => {
            updateAction({
              showAutocompleteContracts: true,
            });
          }}
        />

        {action.showAutocompleteContracts ? (
          <div className="autocomplete-items" style={{ display: "block" }}>
            {contracts?.rows?.map((item) => (
              <WalletSuggestion
                key={item.scope}
                onClick={() => {
                  updateAction({
                    account: item.scope,
                    showAutocompleteContracts: false,
                  });
                }}
              >
                {item.scope}
              </WalletSuggestion>
            ))}
          </div>
        ) : null}
      </div>
      <div
        className="field_row1 autocomplete"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            updateAction({ showAutocompleteNames: false });
        }}
      >
        <label htmlFor={`msig-${action.rowId}-action`}>
          {t("common.action")}
        </label>
        <input
          id={`msig-${action.rowId}-action`}
          type="text"
          value={action.name}
          onChange={(event) => {
            updateAction({ name: event.target.value });
          }}
          onFocus={() => {
            updateAction({ showAutocompleteNames: true });
          }}
        />

        {action.showAutocompleteNames ? (
          <div
            className="autocomplete-items"
            style={{
              display: "block",
              height: "300px",
              overflowY: "scroll",
            }}
          >
            {abi?.abi?.actions?.map(({ name }) => (
              <WalletSuggestion
                key={name}
                onClick={() => {
                  selectName(name);
                }}
              >
                {name}
              </WalletSuggestion>
            ))}
          </div>
        ) : null}
      </div>
      <Authorizations
        formData={formData}
        setFormData={setFormData}
        actionIndex={actionIndex}
      />
      {Object.keys(action.data).length ? (
        <>
          <ActionDataFields
            action={action}
            updateData={(data) => updateAction({ data })}
          />
        </>
      ) : null}
    </div>
  );
}
