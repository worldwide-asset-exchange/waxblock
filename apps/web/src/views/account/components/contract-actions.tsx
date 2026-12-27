import { ABI } from "@wharfkit/antelope";
import { ArrowRight, Braces, List, Pencil } from "lucide-react";
import { use, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { WalletContext } from "../../../app/contexts/wallet-context";
import { useTranslation } from "../../../app/i18n";
import {
  actionFields,
  emptyDraft,
  parseActionData,
  readActionJson,
  validateActionData,
  type ContractField,
} from "../../../app/utilities/contract-action";
import { FieldEditor } from "./contract-fields";

type ActionProps = {
  account: string;
  name: string;
  abi: Partial<ABI.Def>;
  refreshing: boolean;
  refreshFailed: boolean;
  refresh: () => Promise<boolean>;
};

export default function ContractActions(props: ActionProps) {
  const { t } = useTranslation();

  const { name, abi } = props;
  const fields = useMemo(() => actionFields(abi, name), [abi, name]);
  if (!fields)
    return <p role="alert">{t("account.theAbiDoesNotDefineUsable")}</p>;
  return <ActionForm {...props} fields={fields} />;
}

type Data = Record<string, unknown>;

function ActionForm({
  account,
  name,
  abi,
  refreshing,
  refreshFailed,
  refresh,
  fields,
}: ActionProps & { fields: ContractField[] }) {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const [search] = useSearchParams();
  const params = new URLSearchParams(search);
  params.set("definition", "actions:" + name);
  const [draft, setDraft] = useState(() => emptyDraft(fields));
  const [raw, setRaw] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Data | null>(null);
  const prepare = async () => {
    setError("");
    try {
      const data = parseActionData(
        fields,
        raw === null ? draft : readActionJson(raw),
        false,
      );
      validateActionData(ABI.from(abi), name, data);
      if (await refresh()) setReview(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("account.checkTheActionFields"),
      );
    }
  };
  const toggleMode = () => {
    setError("");
    if (raw === null) {
      setRaw(JSON.stringify(draft, null, 2));
      return;
    }
    if (raw === JSON.stringify(draft, null, 2)) {
      setRaw(null);
      return;
    }
    try {
      const parsed = readActionJson(raw);
      setDraft(parseActionData(fields, parsed, false));
      setRaw(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("account.checkTheActionFields"),
      );
    }
  };
  if (review)
    return (
      <ActionReview
        account={account}
        name={name}
        fields={fields}
        data={review}
        refreshing={refreshing || refreshFailed}
        edit={() => setReview(null)}
      />
    );
  return (
    <form
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        if (!refreshing) void prepare();
      }}
    >
      <div className="contract-row-tools">
        <h3>
          {name}{" "}
          <small>
            {fields.length} {fields.length === 1 ? "field" : "fields"}
          </small>
        </h3>
        <div className="contract-buttons">
          <Link
            target="_blank"
            rel="noopener"
            title={t("account.viewAbiInANewTab")}
            to={{ search: params.toString(), hash: "contract-abi" }}
          >
            {t("account.viewAbi")}
          </Link>
          {raw !== null && raw !== JSON.stringify(draft, null, 2) && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRaw(null);
                setError("");
              }}
            >
              {t("account.discardJsonEdits")}
            </button>
          )}
          <button type="button" disabled={refreshing} onClick={toggleMode}>
            {raw === null ? (
              <>
                <Braces size={16} />
                {t("account.editJson")}
              </>
            ) : (
              <>
                <List size={16} />
                {t("account.editFields")}
              </>
            )}
          </button>
        </div>
      </div>
      <fieldset className="contract-form" disabled={refreshing}>
        {raw !== null ? (
          <label className="contract-json">
            {t("account.actionJson")}{" "}
            <span>{t("account.quoteLargeIntegersToPreserveAll")}</span>
            <textarea
              dir="ltr"
              spellCheck={false}
              rows={12}
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
            />
          </label>
        ) : (
          fields.map((field) => (
            <FieldEditor
              key={field.name}
              path={field.name}
              field={field}
              value={draft[field.name]}
              onChange={(value) => setDraft({ ...draft, [field.name]: value })}
            />
          ))
        )}
        {fields.length === 0 && (
          <p>{t("account.thisActionTakesNoArguments")}</p>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        type="submit"
        disabled={refreshing || wallet.transactionPending}
      >
        {t("account.reviewAction")}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}

function ActionReview({
  account,
  name,
  fields,
  data,
  refreshing,
  edit,
}: Pick<ActionProps, "account" | "name" | "refreshing"> & {
  fields: ContractField[];
  data: Data;
  edit: () => void;
}) {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const multisig = wallet.multisig?.mode;
  const confirm = () => {
    if (!wallet.session && !multisig) {
      void wallet.showWalletConnectModal();
      return;
    }
    edit();
    wallet.submitTransaction({
      type: "contractAction",
      actions: [{ account, name, data, actionStruct: { fields } }],
    });
  };
  return (
    <div
      className="contract-review"
      aria-label={t("account.actionReview")}
      role="region"
    >
      <h3>{t("account.reviewContractAction", { account, name })}</h3>
      {wallet.session && !multisig && (
        <p>
          {t("account.walletAuthorization", {
            actor: String(wallet.session.actor),
            permission: String(wallet.session.permission),
          })}
        </p>
      )}
      <dl>
        {Object.entries(data).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>
              <code>
                {typeof value === "string"
                  ? value || '""'
                  : JSON.stringify(value, null, 2)}
              </code>
            </dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>{t("account.rawJson")}</summary>
        <pre dir="ltr">{JSON.stringify(data, null, 2)}</pre>
      </details>
      <div className="contract-buttons">
        <button type="button" onClick={edit}>
          <Pencil size={15} />
          {t("account.editFields")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={refreshing || wallet.transactionPending}
          onClick={confirm}
        >
          {multisig
            ? t("account.addToMultisig")
            : wallet.session
              ? t("account.submitTransaction")
              : t("account.connectWallet")}
        </button>
      </div>
    </div>
  );
}
