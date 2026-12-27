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

import { useTranslation } from "../../../app/i18n";
import { copyText } from "../../../app/utilities/clipboard";
import { numberFormat } from "../../../app/utilities/format";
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
  const { t } = useTranslation();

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
  const [notice, setNotice] = useState<{
    copied: boolean;
    label: string | number;
  } | null>(null);
  const copy = useCallback(async (text: string, label: string | number) => {
    setNotice({ copied: await copyText(text), label });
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
          {t("account.tableRows")}{" "}
          <small aria-live="polite">
            {t("account.rowsLoaded", { total: numberFormat(rows.length) })}
          </small>
          {columns.length > 0 && (
            <small> {t("account.selectAValueToCopy")}</small>
          )}
        </h3>
        <div className="contract-buttons">
          {columns.length > 0 && (
            <button
              type="button"
              aria-label={t("account.wrapValues")}
              aria-pressed={wrap}
              title={t("account.wrapValues")}
              onClick={() => setWrap(!wrap)}
            >
              <WrapText size={16} />
              <span className="desktop-label">{t("account.wrapValues")}</span>
            </button>
          )}
          {columns.length > 1 && (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
            >
              <Columns3 size={16} />
              {t("account.columns")}{" "}
              <small>
                {visible.length}/{columns.length}
              </small>
            </button>
          )}
          <CopyButton
            link
            label={t("account.copyQueryLink")}
            text={queryLink}
          />
          {onExpand && (
            <button type="button" className="expand-table" onClick={onExpand}>
              <Maximize2 size={16} aria-hidden="true" />{" "}
              {t("account.expandTable")}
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
            {t("account.showAll")}
          </button>
        </div>
      )}
      <span role="status" className="copy-message">
        {notice &&
          (!notice.copied
            ? t("account.copyFailed")
            : typeof notice.label === "number"
              ? t("account.copiedRow", { number: numberFormat(notice.label) })
              : t("account.copiedValue", { label: notice.label }))}
      </span>
      <RowMenu menu={menu} rows={rows} table={table} copy={copy} />
      {!rows.length ? (
        <p role="status">{t("account.noRowsFound")}</p>
      ) : (
        <div
          className="contract-results"
          role="region"
          aria-label={t("account.tableResults", { table })}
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
  copy: (text: string, label: string | number) => void;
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
  const { t } = useTranslation();

  return (
    <tr>
      <td>
        <Menu.Trigger
          handle={menu}
          payload={number}
          className="row-menu-trigger"
          aria-label={t("account.rowActions", { number: numberFormat(number) })}
        >
          {numberFormat(number)}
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
              title={t("account.copyField", { name })}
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
  const { t } = useTranslation();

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
                  aria-label={t("account.rowActions", {
                    number: numberFormat(payload),
                  })}
                >
                  <Menu.Item onClick={() => copy(rowJson(payload), payload)}>
                    <Copy size={16} aria-hidden="true" />{" "}
                    {t("account.copyRowJson")}
                  </Menu.Item>
                  <Menu.Item
                    onClick={() =>
                      setSelected({
                        number: numberFormat(payload),
                        json: rowJson(payload),
                      })
                    }
                  >
                    <Braces size={16} aria-hidden="true" />{" "}
                    {t("account.viewJson")}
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
          aria-label={t("account.tableRowJson", {
            table,
            number: numberFormat(selected.number),
          })}
          onClose={() => {
            setSelected(null);
            triggerRef.current?.focus();
          }}
        >
          <div className="contract-row-tools">
            <h3>
              {t("account.tableRow", {
                table,
                number: numberFormat(selected.number),
              })}
            </h3>
            <div className="contract-buttons">
              <CopyButton
                label={t("account.copyRowJson")}
                text={selected.json}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={t("account.close")}
                onClick={(event) =>
                  event.currentTarget.closest("dialog")?.close()
                }
              >
                <X size={19} />
              </button>
            </div>
          </div>
          <pre dir="ltr" tabIndex={0}>
            {selected.json}
          </pre>
        </dialog>
      )}
    </>
  );
}
