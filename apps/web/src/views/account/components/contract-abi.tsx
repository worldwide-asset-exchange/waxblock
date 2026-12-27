import type { ABI } from "@wharfkit/antelope";
import { ArrowUpRight, ChevronRight, Download, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import JsonViewer from "../../../app/components/ui/JsonViewer";
import { contractItemLocation } from "../../../app/utilities/route-tabs";
import { CopyButton } from "./contract-controls";

type Definition = {
  name: string;
  section: string;
  entry: Record<string, unknown>;
  fields: ABI.Field[];
};

function definitions(abi: Partial<ABI.Def>) {
  const list: Definition[] = [];
  for (const section of [
    "actions",
    "tables",
    "structs",
    "types",
    "variants",
    "action_results",
  ]) {
    const entries = abi[section];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const name = entry?.name ?? entry?.new_type_name;
      if (typeof name !== "string") continue;
      const fields = Array.isArray(entry.fields)
        ? entry.fields.filter(
            (field) =>
              typeof field?.name === "string" && typeof field.type === "string",
          )
        : [];
      list.push({ name, section, entry, fields });
    }
  }
  return list;
}

function downloadAbi(account: string, json: string) {
  const link = document.createElement("a");
  link.download = account + ".abi.json";
  const url = URL.createObjectURL(
    new Blob([json], { type: "application/json" }),
  );
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ContractAbi({
  account,
  abi,
}: {
  account: string;
  abi: Partial<ABI.Def>;
}) {
  const [params] = useSearchParams();
  const selected = params.get("definition");
  const list = useMemo(() => definitions(abi), [abi]);
  const sections = [...new Set(list.map((item) => item.section))];
  const target = list.find(
    (item) => item.section + ":" + item.name === selected,
  );
  const [filter, setFilter] = useState("");
  const [section, setSection] = useState(
    target?.section ?? (list.length ? "all" : "raw"),
  );
  const term = filter.trim().toLowerCase();
  const matches = list.filter(
    (item) =>
      (section === "all" || section === item.section) &&
      [
        item.name,
        item.entry.type,
        ...item.fields.flatMap((f) => [f.name, f.type]),
      ].some(
        (value) =>
          typeof value === "string" && value.toLowerCase().includes(term),
      ),
  );
  if (target && matches.includes(target))
    matches.sort((a, b) => Number(b === target) - Number(a === target));
  const json = useMemo(() => JSON.stringify(abi, null, 2), [abi]);
  return (
    <>
      <div className="contract-row-tools">
        <h3>
          Definitions <small>{String(abi.version ?? "")}</small>
        </h3>
        <div className="contract-buttons">
          <CopyButton label="Copy ABI" text={json} />
          <button type="button" onClick={() => downloadAbi(account, json)}>
            <Download size={15} />
            Download ABI
          </button>
        </div>
      </div>
      <div className="abi-tools">
        <select
          aria-label="ABI section"
          value={section}
          onChange={(event) => setSection(event.target.value)}
        >
          <option value="all">All definitions ({list.length})</option>
          {sections.map((key) => (
            <option key={key} value={key}>
              {key} ({list.filter((item) => item.section === key).length})
            </option>
          ))}
          <option value="raw">Full ABI JSON</option>
        </select>
        {section !== "raw" && (
          <label className="contract-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="Search definitions"
              placeholder="Search names, fields and types"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </label>
        )}
      </div>
      {section === "raw" ? (
        <JsonViewer value={abi} />
      ) : (
        <>
          {!matches.length && <p role="status">No matching definitions.</p>}
          {matches.map((item) => (
            <AbiDefinition
              key={item.section + ":" + item.name}
              item={item}
              list={list}
              expanded={target === item}
            />
          ))}
        </>
      )}
    </>
  );
}

function AbiDefinition({
  item,
  list,
  expanded,
}: {
  item: Definition;
  list: Definition[];
  expanded: boolean;
}) {
  const { section, name, fields, entry } = item;
  const [open, setOpen] = useState<boolean | null>(null);
  return (
    <details
      className="abi-definition"
      open={open ?? expanded}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <ChevronRight size={16} />
        <strong>{name}</strong>
        <small>{section}</small>
        <code>
          {typeof entry.type === "string"
            ? entry.type
            : fields.length
              ? fields.length + " fields"
              : ""}
        </code>
      </summary>
      {(open ?? expanded) && <DefinitionBody item={item} list={list} />}
    </details>
  );
}

function DefinitionBody({
  item,
  list,
}: {
  item: Definition;
  list: Definition[];
}) {
  const [params] = useSearchParams();
  const { section, name, fields, entry } = item;
  const kind =
    section === "actions" ? "action" : section === "tables" ? "table" : null;
  const typeLink = (type: string) => {
    const base = type.replace(/(\[\d*\]|[?$])+$/g, "");
    const target = list.find(
      (d) =>
        ["structs", "types", "variants"].includes(d.section) && d.name === base,
    );
    if (!target) return <code>{type}</code>;
    const next = new URLSearchParams(params);
    next.set("definition", target.section + ":" + target.name);
    return (
      <Link to={{ search: next.toString(), hash: "contract-abi" }}>
        {type}
        <ArrowUpRight size={14} />
      </Link>
    );
  };
  return (
    <div className="abi-body">
      {typeof entry.type === "string" && <p>Type {typeLink(entry.type)}</p>}
      {typeof entry.base === "string" && entry.base && (
        <p>Extends {typeLink(entry.base)}</p>
      )}
      {fields.length > 0 ? (
        <dl>
          {fields.map((field) => (
            <div key={field.name}>
              <dt>{field.name}</dt>
              <dd>{typeLink(field.type)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <JsonViewer value={entry} />
      )}
      <div className="contract-buttons">
        {kind && (
          <Link to={contractItemLocation(params, kind, name)}>
            Open {kind}
            <ArrowUpRight size={15} />
          </Link>
        )}
        <CopyButton
          label="Copy definition"
          text={JSON.stringify(entry, null, 2)}
        />
      </div>
    </div>
  );
}
