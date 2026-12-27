import { Menu } from "@base-ui/react/menu";
import {
  Braces,
  Columns3,
  Copy,
  Ellipsis,
  Maximize2,
  WrapText,
  X,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { copyText } from "../../../app/utilities/clipboard";
import { CopyButton } from "./contract-controls";

type Row = Record<string, unknown>;

function cellText(value: unknown) {
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export default function ContractRows({
  table,
  queryLink,
  pages,
  cursors,
  onExpand,
}: {
  table: string;
  queryLink: string;
  pages: { rows: Row[] }[];
  cursors: unknown[];
  onExpand?: () => void;
}) {
  const { rows, columns } = useMemo(() => {
    const rows = pages.flatMap((page, i) =>
      page.rows.map((row, offset) => ({
        row: row && typeof row === "object" ? row : { value: row },
        key: `${cursors[i]}:${offset}`,
      })),
    );
    return {
      rows,
      columns: [...new Set(rows.flatMap(({ row }) => Object.keys(row)))],
    };
  }, [pages, cursors]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [wrap, setWrap] = useState(false);
  const [open, setOpen] = useState(false);
  const visible = useMemo(
    () => columns.filter((name) => !hidden.has(name)),
    [columns, hidden],
  );
  const [menu] = useState(() => Menu.createHandle<number>());
  const [notice, setNotice] = useState<{ message: string } | null>(null);
  const copy = useCallback(async (text: string, label: string) => {
    const result = await copyText(text);
    setNotice({ message: result === "Copied" ? `Copied ${label}` : result });
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <>
      <div className="contract-row-tools">
        <h3>
          Table rows <small aria-live="polite">{rows.length} loaded</small>
          {columns.length > 0 && <small> · Select a value to copy</small>}
        </h3>
        <div className="contract-buttons">
          {columns.length > 0 && (
            <button
              type="button"
              aria-label="Wrap values"
              aria-pressed={wrap}
              title="Wrap values"
              onClick={() => setWrap(!wrap)}
            >
              <WrapText size={16} />
              <span className="desktop-label">Wrap values</span>
            </button>
          )}
          {columns.length > 1 && (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
            >
              <Columns3 size={16} />
              Columns{" "}
              <small>
                {visible.length}/{columns.length}
              </small>
            </button>
          )}
          <CopyButton link label="Copy query link" text={queryLink} />
          {onExpand && (
            <button type="button" className="expand-table" onClick={onExpand}>
              <Maximize2 size={16} aria-hidden="true" /> Expand table
            </button>
          )}
        </div>
      </div>
      {open && (
        <div className="contract-columns">
          {columns.map((name) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={!hidden.has(name)}
                disabled={visible.length === 1 && visible[0] === name}
                onChange={(event) => {
                  const next = new Set(hidden);
                  if (event.target.checked) next.delete(name);
                  else next.add(name);
                  setHidden(next);
                }}
              />
              {name}
            </label>
          ))}
          <button type="button" onClick={() => setHidden(new Set())}>
            Show all
          </button>
        </div>
      )}
      <span role="status" className="copy-message">
        {notice?.message}
      </span>
      <RowMenu menu={menu} rows={rows} table={table} copy={copy} />
      {!rows.length ? (
        <p role="status">No rows found.</p>
      ) : (
        <div
          className="contract-results"
          role="region"
          aria-label={`${table} results`}
          tabIndex={0}
        >
          <table className={wrap ? "wrap-values" : undefined}>
            <thead>
              <tr>
                <th scope="col">#</th>
                {visible.map((name) => {
                  const split = name.lastIndexOf("_") + 1;
                  return (
                    <th key={name} scope="col">
                      <span>
                        {name.slice(0, split)}
                        <wbr />
                        {name.slice(split)}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ row, key }, index) => (
                <ResultRow
                  key={key}
                  row={row}
                  number={index + 1}
                  columns={visible}
                  menu={menu}
                  copy={copy}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

type RowControls = {
  menu: Menu.Handle<number>;
  copy: (text: string, label: string) => void;
};

const ResultRow = memo(function ResultRow({
  row,
  number,
  columns,
  menu,
  copy,
}: RowControls & {
  row: Row;
  number: number;
  columns: string[];
}) {
  return (
    <tr>
      <td>
        <Menu.Trigger
          handle={menu}
          payload={number}
          className="row-menu-trigger"
          aria-label={`Row ${number} actions`}
        >
          {number}
          <Ellipsis size={17} aria-hidden="true" />
        </Menu.Trigger>
      </td>
      {columns.map((name) => {
        if (!Object.prototype.hasOwnProperty.call(row, name))
          return <td key={name}>—</td>;
        const value = cellText(row[name]);
        return (
          <td key={name}>
            <button
              type="button"
              className="copy-value"
              title={`Copy ${name}`}
              onClick={() => copy(value, name)}
            >
              {value || '""'}
            </button>
          </td>
        );
      })}
    </tr>
  );
});

function openRowDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal();
}

function RowMenu({
  menu,
  rows,
  table,
  copy,
}: RowControls & {
  rows: { row: Row }[];
  table: string;
}) {
  const [selected, setSelected] = useState<{
    number: number;
    json: string;
  } | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const rowJson = (number: number) =>
    JSON.stringify(rows[number - 1].row, null, 2);
  return (
    <>
      <Menu.Root
        handle={menu}
        onOpenChange={(open, details) => {
          if (open && details.trigger instanceof HTMLElement)
            triggerRef.current = details.trigger;
        }}
      >
        {({ payload }) =>
          payload != null && (
            <Menu.Portal>
              <Menu.Positioner
                className="contract-positioner"
                align="start"
                sideOffset={4}
              >
                <Menu.Popup
                  className="contract-popup contract-row-menu"
                  aria-label={`Row ${payload} actions`}
                >
                  <Menu.Item
                    onClick={() =>
                      copy(rowJson(payload), `row ${payload} JSON`)
                    }
                  >
                    <Copy size={16} aria-hidden="true" /> Copy row JSON
                  </Menu.Item>
                  <Menu.Item
                    onClick={() =>
                      setSelected({ number: payload, json: rowJson(payload) })
                    }
                  >
                    <Braces size={16} aria-hidden="true" /> View JSON
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          )
        }
      </Menu.Root>
      {selected && (
        <dialog
          className="contract-row-json"
          ref={openRowDialog}
          aria-label={`${table} row ${selected.number} JSON`}
          onClose={() => {
            setSelected(null);
            triggerRef.current?.focus();
          }}
        >
          <div className="contract-row-tools">
            <h3>
              {table} · Row {selected.number}
            </h3>
            <div className="contract-buttons">
              <CopyButton label="Copy row JSON" text={selected.json} />
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={(event) =>
                  event.currentTarget.closest("dialog")?.close()
                }
              >
                <X size={19} />
              </button>
            </div>
          </div>
          <pre tabIndex={0}>{selected.json}</pre>
        </dialog>
      )}
    </>
  );
}
