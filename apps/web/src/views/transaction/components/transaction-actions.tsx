import { memo, useRef, useState } from "react";
import { Link } from "react-router";

import DisplayActionData from "../../../app/components/blockchain/action/display-action-data";
import { parseTransfer } from "../../../app/components/blockchain/action/parse-transfer";
import { TransferDetails } from "../../../app/components/blockchain/action/transfer";
import JsonViewer from "../../../app/components/ui/JsonViewer";
import Pagination from "../../../app/components/ui/Pagination";
import { Trans, useTranslation } from "../../../app/i18n";
import type { ChainAction } from "../../../app/types/blockchain";

import "./transaction-actions.css";

const pageSize = 20;

function ActionData({ action }: { action: ChainAction }) {
  const { t } = useTranslation();

  const { account, name, data } = action;
  if (!data) return t("transaction.dataUnavailable");
  if (typeof data !== "object") return <code>{String(data)}</code>;
  if (!Object.keys(data).length) return t("transaction.noActionData");
  if (name !== "transfer") return <DisplayActionData action={action} />;

  const transfer = parseTransfer(account, data);
  if (!transfer) return <JsonViewer value={data} />;
  return (
    <>
      <div className="action-transfer">
        <strong>
          <bdi dir="ltr">{transfer.quantity}</bdi>
        </strong>
        <span>
          <Trans
            i18nKey="transaction.transfer"
            components={{
              sender: (
                <Link to={"/account/" + transfer.from}>{transfer.from}</Link>
              ),
              receiver: (
                <Link to={"/account/" + transfer.to}>{transfer.to}</Link>
              ),
            }}
          />
        </span>
      </div>
      <TransferDetails transfer={transfer} />
    </>
  );
}

const TransactionActions = memo(function TransactionActions({
  actions,
}: {
  actions: ChainAction[];
}) {
  const { t } = useTranslation();

  const [page, setPage] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  if (!actions.length)
    return <p>{t("transaction.noTopLevelActionsInThisTransaction")}</p>;

  const pageCount = Math.ceil(actions.length / pageSize);
  const current = Math.min(page, pageCount - 1);
  const start = current * pageSize;
  const visible = actions
    .slice(start, start + pageSize)
    .map((action, offset) => ({ action, ordinal: start + offset }));
  const pagination = pageCount > 1 && (
    <Pagination
      page={current}
      pageCount={pageCount}
      ariaLabel={t("transaction.actionPages")}
      onPageChange={(next) => {
        setPage(next);
        topRef.current?.focus({ preventScroll: true });
        topRef.current?.scrollIntoView({ block: "start" });
      }}
    />
  );

  return (
    <div ref={topRef} tabIndex={-1} className="transaction-actions">
      {pagination && (
        <div className="action-paging">
          <span aria-live="polite">
            {t("transaction.actionRange", {
              first: start + 1,
              last: start + visible.length,
              count: actions.length,
            })}
          </span>
          {pagination}
        </div>
      )}
      <ol aria-label={t("transaction.transactionActions")}>
        {visible.map(({ action, ordinal }) => (
          <li key={ordinal}>
            <div className="action-contract">
              <Link to={`/account/${action.account}`}>{action.account}</Link>::
              {action.name}
            </div>
            <div className="action-data">
              <ActionData action={action} />
            </div>
            <div className="action-auth">
              {t("common.authorization")}{" "}
              {action.authorization?.length
                ? action.authorization.map(({ actor, permission }) => (
                    <span key={`${actor}@${permission}`}>
                      <Link to={`/account/${actor}`}>{actor}</Link>@{permission}
                    </span>
                  ))
                : action.authorization
                  ? t("common.none")
                  : t("common.unknown")}
            </div>
          </li>
        ))}
      </ol>
      {pagination}
    </div>
  );
});

export default TransactionActions;
