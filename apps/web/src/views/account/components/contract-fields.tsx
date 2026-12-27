import { Plus, X } from "lucide-react";
import { useState } from "react";

import { useTranslation } from "../../../app/i18n";
import {
  initial,
  type ContractField,
} from "../../../app/utilities/contract-action";

type Props = {
  field: ContractField;
  path: string;
  value: unknown;
  onChange: (value: unknown) => void;
};

export function FieldEditor({ field, path, value, onChange }: Props) {
  const { t } = useTranslation();

  const title = (
    <>
      {field.name}{" "}
      <span>
        {field.optional
          ? t("account.optionalType", { type: field.type })
          : field.type}
      </span>
    </>
  );
  if (field.fields || field.item || (field.optional && field.allowEmpty)) {
    return (
      <fieldset className="structured-field">
        <legend>{title}</legend>
        {field.optional && (
          <label className="include-field">
            <input
              type="checkbox"
              checked={value != null}
              onChange={(event) =>
                onChange(event.target.checked ? initial(field) : null)
              }
            />
            {t("account.includeField", { field: field.name })}
          </label>
        )}
        {value != null &&
          (field.item ? (
            <ArrayEditor
              key={path}
              field={field}
              path={path}
              value={value as unknown[]}
              onChange={onChange}
            />
          ) : field.fields ? (
            <div className="contract-form">
              {field.fields.map((child) => (
                <FieldEditor
                  key={child.name}
                  path={path + "." + child.name}
                  field={child}
                  value={value[child.name]}
                  onChange={(item) =>
                    onChange({
                      ...(value as Record<string, unknown>),
                      [child.name]: item,
                    })
                  }
                />
              ))}
            </div>
          ) : (
            <ScalarInput
              field={field}
              path={path}
              value={value}
              onChange={onChange}
            />
          ))}
      </fieldset>
    );
  }
  return (
    <label className={field.kind === "json" ? "contract-json" : ""}>
      {title}
      <ScalarInput
        field={field}
        path={path}
        value={value}
        onChange={onChange}
      />
    </label>
  );
}

function ScalarInput({ field, path, value, onChange }: Props) {
  const { t } = useTranslation();

  const props = {
    name: path,
    required: !field.optional && !field.allowEmpty,
    "aria-label": path,
  };
  if (field.kind === "bool")
    return (
      <select
        {...props}
        value={String(value ?? "")}
        onChange={(event) =>
          onChange(
            event.target.value === "" ? null : event.target.value === "true",
          )
        }
      >
        <option value="">
          {field.optional ? t("account.omit") : t("account.chooseAValue")}
        </option>
        <option value="true">{t("account.booleanTrue")}</option>
        <option value="false">{t("account.booleanFalse")}</option>
      </select>
    );
  if (field.kind === "json")
    return (
      <textarea
        {...props}
        rows={3}
        value={
          typeof value === "string" ? value : JSON.stringify(value ?? null)
        }
        onChange={(event) => onChange(event.target.value)}
        placeholder={
          field.variant
            ? '["type", value]'
            : t("account.jsonQuoteLargeIntegers")
        }
        spellCheck={false}
      />
    );
  return (
    <input
      {...props}
      type="text"
      inputMode={
        /^(?:uint(?:8|16|32|64|128)|varuint32)$/.test(field.baseType)
          ? "numeric"
          : "text"
      }
      autoCapitalize="none"
      spellCheck={false}
      value={String(value ?? "")}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function ArrayEditor({
  field,
  path,
  value,
  onChange,
}: Props & { value: unknown[] }) {
  const { t } = useTranslation();

  const [keys, setKeys] = useState(() =>
    value.map((_, index) => String(index)),
  );
  return (
    <div className="array-editor">
      {value.map((item, index) => {
        const itemPath = `${path}[${index}]`;
        return (
          <div key={keys[index]} className="array-entry">
            <span>{index + 1}</span>
            {field.item.fields || field.item.item ? (
              <FieldEditor
                path={itemPath}
                field={field.item}
                value={item}
                onChange={(next) =>
                  onChange(value.map((v, i) => (i === index ? next : v)))
                }
              />
            ) : (
              <ScalarInput
                path={itemPath}
                field={field.item}
                value={item}
                onChange={(next) =>
                  onChange(value.map((v, i) => (i === index ? next : v)))
                }
              />
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={t("account.removeItem", { path: itemPath })}
              onClick={() => {
                setKeys(keys.filter((_, i) => i !== index));
                onChange(value.filter((_, i) => i !== index));
              }}
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        disabled={field.size != null && value.length >= field.size}
        onClick={() => {
          setKeys([...keys, crypto.randomUUID()]);
          onChange([...value, initial(field.item)]);
        }}
      >
        <Plus size={16} />
        {t("account.addItem")}
      </button>
    </div>
  );
}
