import type { UseQueryResult } from "@tanstack/react-query";
import type { ABI } from "@wharfkit/antelope";
import { Braces, RefreshCw, Table2, Terminal } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import ContractAbi from "./contract-abi";
import ContractActions from "./contract-actions";
import { ActionBrowser } from "./contract-controls";
import ContractTables from "./contract-tables";

import "./contract.css";

type ExplorerProps = {
  account: string;
  activeTab: string;
  query: UseQueryResult<{ account_name: string; abi?: Partial<ABI.Def> }>;
};

function contractNames(entries: ABI.Action[] | ABI.Table[]) {
  if (!Array.isArray(entries)) return [];
  const names = new Set<string>();
  for (const entry of entries) {
    if (typeof entry?.name === "string" && entry.name) names.add(entry.name);
  }
  return [...names];
}

export default function ContractExplorer({
  account,
  activeTab,
  query,
}: ExplorerProps) {
  const [search] = useSearchParams();
  const { schema, abi, changed, refresh } = useContractSchema(query);
  const { isFetching, isPending, isError } = query;
  const tables = contractNames(abi?.tables);
  const actions = contractNames(abi?.actions);
  let content;
  if (isPending) content = <p role="status">Loading contract ABI...</p>;
  else if (isError && !abi)
    content = (
      <p role="alert">Could not load the contract ABI. Refresh to try again.</p>
    );
  else if (!abi)
    content = <p role="status">This account has no published ABI.</p>;
  else if (activeTab === "contract-abi")
    content = (
      <ContractAbi
        key={schema + search.toString()}
        account={account}
        abi={abi}
      />
    );
  else
    content = (
      <ContractSelection
        key={schema}
        account={account}
        activeTab={activeTab}
        query={query}
        refresh={refresh}
        names={activeTab === "contract-tables" ? tables : actions}
      />
    );
  return (
    <div className={`tab active no_scroll contract-explorer ${activeTab}`}>
      <ContractHeading
        activeTab={activeTab}
        tables={tables}
        actions={actions}
        refreshing={isFetching}
        refresh={refresh}
      />
      {isError && abi && (
        <p role="alert">
          Could not refresh the ABI. Showing the last loaded version. Refresh
          the ABI before submitting an action.
        </p>
      )}
      {changed && !isError && (
        <p role="status">
          The ABI changed. Check the new fields before continuing.
        </p>
      )}
      {content}
    </div>
  );
}

function ContractSelection({
  account,
  activeTab,
  query,
  refresh,
  names,
}: ExplorerProps & { refresh: () => Promise<boolean>; names: string[] }) {
  const [search] = useSearchParams();
  const tables = activeTab === "contract-tables";
  const kind = tables ? "table" : "action";
  const requested = search.get(kind);
  const selected = requested || (tables ? names[0] : "");
  if (!names.length) return <p role="status">This ABI lists no {kind}s.</p>;
  const valid = names.includes(selected);
  const missing = (
    <p role="alert">The requested {kind} is missing from this ABI.</p>
  );
  if (tables)
    return (
      <ContractTables
        account={account}
        table={valid ? selected : ""}
        names={names}
      />
    );
  return (
    <div className="contract-workspace">
      <ActionBrowser names={names} selected={valid ? selected : ""} />
      <div className="contract-editor">
        {valid ? (
          <ContractActions
            key={selected}
            account={account}
            name={selected}
            abi={query.data.abi}
            refreshing={query.isFetching}
            refreshFailed={query.isError}
            refresh={refresh}
          />
        ) : requested ? (
          missing
        ) : (
          <p role="status">
            Choose an action to inspect its fields and prepare a transaction.
          </p>
        )}
      </div>
    </div>
  );
}

function ContractHeading({
  activeTab,
  tables,
  actions,
  refreshing: isFetching,
  refresh,
}: {
  activeTab: string;
  tables: string[];
  actions: string[];
  refreshing: boolean;
  refresh: () => Promise<boolean>;
}) {
  const [search] = useSearchParams();
  const tabs = [
    {
      id: "contract-tables",
      title: "Tables",
      Icon: Table2,
      names: tables,
    },
    {
      id: "contract-actions",
      title: "Actions",
      Icon: Terminal,
      names: actions,
    },
    { id: "contract-abi", title: "ABI", Icon: Braces, names: null },
  ];
  return (
    <div className="contract-heading">
      <nav aria-label="Contract sections">
        {tabs.map(({ id, title, Icon, names }) => (
          <Link
            key={id}
            to={{ search: search.toString(), hash: id }}
            aria-current={id === activeTab ? "page" : undefined}
          >
            <Icon size={16} aria-hidden="true" />
            {title}
            {names && <small>{names.length}</small>}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        aria-label="Refresh ABI"
        title="Refresh ABI"
        disabled={isFetching}
        onClick={() => void refresh()}
      >
        <RefreshCw size={15} aria-hidden="true" />
        <span className="desktop-label">
          {isFetching ? "Loading ABI…" : "Refresh ABI"}
        </span>
      </button>
    </div>
  );
}

function useContractSchema(query: ExplorerProps["query"]) {
  const [changed, setChanged] = useState(false);
  const { data, refetch } = query;
  const abi = data?.abi;
  const schema = useMemo(() => JSON.stringify(abi), [abi]);
  const refresh = async () => {
    const latest = await refetch();
    // React Query shares unchanged JSON between successful reads.
    setChanged(Boolean(abi && latest.data?.abi && latest.data.abi !== abi));
    return latest.isSuccess && latest.data.abi === abi;
  };
  return { schema, abi, changed, refresh };
}
