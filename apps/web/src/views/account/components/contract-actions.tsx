import { ABI } from "@wharfkit/antelope";
import { ArrowRight, Braces, List, Pencil } from "lucide-react";
import { use, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { WalletContext } from "../../../app/contexts/wallet-context";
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
  const { name, abi } = props;
  const fields = useMemo(() => actionFields(abi, name), [abi, name]);
  if (!fields)
    return (
      <p role="alert">The ABI does not define usable fields for this action.</p>
    );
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
      setError(err instanceof Error ? err.message : "Check the action fields.");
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
      setError(err instanceof Error ? err.message : "Check the action fields.");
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
            title="View ABI in a new tab"
            to={{ search: params.toString(), hash: "contract-abi" }}
          >
            View ABI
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
              Discard JSON edits
            </button>
          )}
          <button type="button" disabled={refreshing} onClick={toggleMode}>
            {raw === null ? (
              <>
                <Braces size={16} />
                Edit JSON
              </>
            ) : (
              <>
                <List size={16} />
                Edit fields
              </>
            )}
          </button>
        </div>
      </div>
      <fieldset className="contract-form" disabled={refreshing}>
        {raw !== null ? (
          <label className="contract-json">
            Action JSON{" "}
            <span>Quote large integers to preserve all digits.</span>
            <textarea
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
        {fields.length === 0 && <p>This action takes no arguments.</p>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        type="submit"
        disabled={refreshing || wallet.transactionPending}
      >
        Review action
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
    <div className="contract-review" aria-label="Action review" role="region">
      <h3>
        Review {account}::{name}
      </h3>
      {wallet.session && !multisig && (
        <p>
          Wallet {String(wallet.session.actor)}@
          {String(wallet.session.permission)}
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
        <summary>Raw JSON</summary>
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </details>
      <div className="contract-buttons">
        <button type="button" onClick={edit}>
          <Pencil size={15} />
          Edit fields
        </button>
        <button
          type="button"
          className="primary"
          disabled={refreshing || wallet.transactionPending}
          onClick={confirm}
        >
          {multisig
            ? "Add to multisig"
            : wallet.session
              ? "Submit transaction"
              : "Connect wallet"}
        </button>
      </div>
    </div>
  );
}
