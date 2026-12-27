import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  Search,
} from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import DropdownMenu from "../../../app/components/ui/DropdownMenu";
import { copyText } from "../../../app/utilities/clipboard";
import { contractItemLocation } from "../../../app/utilities/route-tabs";

export function CopyButton({
  text,
  label,
  link = false,
}: {
  text: string;
  label: string;
  link?: boolean;
}) {
  const [status, setStatus] = useState("");
  const Icon = status === "Copied" ? Check : link ? Link2 : Copy;
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        onBlur={() => setStatus("")}
        onClick={async () => setStatus(await copyText(text))}
      >
        <Icon size={15} aria-hidden="true" />
        {status || label}
      </button>
      <span className="sr-only" role="status">
        {status}
      </span>
    </>
  );
}

type PickerProps = {
  names: string[];
  selected: string;
  kind: "action" | "table";
};

function ContractList({
  names,
  selected,
  kind,
  onSelect,
}: PickerProps & { onSelect?: () => void }) {
  const [search] = useSearchParams();
  const [filter, setFilter] = useState("");
  const matches = names.filter((name) =>
    name.includes(filter.trim().toLowerCase()),
  );
  return (
    <div className="contract-list">
      <label className="contract-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label={`Search ${kind}s`}
          placeholder={`Search ${kind}s`}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </label>
      <div className="contract-options">
        {matches.map((name) => {
          return (
            <Link
              key={name}
              to={contractItemLocation(search, kind, name, selected)}
              aria-current={name === selected ? "page" : undefined}
              onClick={onSelect}
            >
              {name}
              {name === selected && (
                <ChevronRight size={16} aria-hidden="true" />
              )}
            </Link>
          );
        })}
        {!matches.length && <p role="status">No matching {kind}s.</p>}
      </div>
    </div>
  );
}

export function ContractPicker(props: PickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu
      open={open}
      onOpenChange={setOpen}
      className="contract-picker"
      positionerClassName="contract-positioner"
      popupClassName="contract-popup"
      trigger={
        <button
          type="button"
          aria-label={`Choose ${props.kind}, ${props.selected || "none selected"}`}
        >
          {props.selected || "Select " + props.kind}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      }
    >
      <ContractList {...props} onSelect={() => setOpen(false)} />
    </DropdownMenu>
  );
}

export function ActionBrowser({
  names,
  selected,
}: {
  names: string[];
  selected: string;
}) {
  return (
    <>
      <aside aria-label="Contract actions">
        <ContractList kind="action" names={names} selected={selected} />
      </aside>
      <ContractPicker kind="action" names={names} selected={selected} />
    </>
  );
}
