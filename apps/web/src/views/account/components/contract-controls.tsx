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
import { useTranslation } from "../../../app/i18n";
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
  const { t } = useTranslation();

  const [copied, setCopied] = useState<boolean | null>(null);
  const feedback =
    copied === null ? "" : t(copied ? "common.copied" : "account.copyFailed");
  const Icon = copied ? Check : link ? Link2 : Copy;
  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        onBlur={() => setCopied(null)}
        onClick={async () => setCopied(await copyText(text))}
      >
        <Icon size={15} aria-hidden="true" />
        {feedback || label}
      </button>
      <span className="sr-only" role="status">
        {feedback}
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
  const { t } = useTranslation();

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
          aria-label={t(
            kind === "table" ? "account.searchTables" : "account.searchActions",
          )}
          placeholder={t(
            kind === "table" ? "account.searchTables" : "account.searchActions",
          )}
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
        {!matches.length && (
          <p role="status">
            {t(
              kind === "table"
                ? "account.noMatchingTables"
                : "account.noMatchingActions",
            )}
          </p>
        )}
      </div>
    </div>
  );
}

export function ContractPicker(props: PickerProps) {
  const { t } = useTranslation();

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
          aria-label={t(
            props.kind === "table"
              ? "account.chooseTable"
              : "account.chooseAction",
            { selected: props.selected || t("account.noneSelected") },
          )}
        >
          {props.selected ||
            t(
              props.kind === "table"
                ? "account.selectTable"
                : "account.selectAction",
            )}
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
  const { t } = useTranslation();

  return (
    <>
      <aside aria-label={t("account.contractActions")}>
        <ContractList kind="action" names={names} selected={selected} />
      </aside>
      <ContractPicker kind="action" names={names} selected={selected} />
    </>
  );
}
