import { memo, useRef, useState } from "react";
import { Link } from "react-router";
import DisplayActionData from "../../../app/components/blockchain/action/display-action-data";
import JsonViewer from "../../../app/components/ui/JsonViewer";
import Pagination from "../../../app/components/ui/Pagination";
import type { ChainAction } from "../../../app/types/blockchain";
import "./transaction-actions.css";

const pageSize = 20;

function ActionData({ action }: { action: ChainAction }) {
  const { account, name, data } = action;
  if (!data) return "Data unavailable";
  if (typeof data !== "object") return <code>{String(data)}</code>;
  if (!Object.keys(data).length) return "No action data";
  if (name !== "transfer") return <DisplayActionData action={action} />;

  const {
    from,
    to,
    quantity,
    amount,
    symbol,
    memo,
    asset_ids,
    assetids,
    ...extra
  } = data;
  const ids = asset_ids ?? (account === "simpleassets" ? assetids : undefined);
  const assets =
    Array.isArray(ids) &&
    ids.length &&
    ids.every((id) =>
      typeof id === "string"
        ? /^\d+$/.test(id)
        : Number.isSafeInteger(id) && id >= 0,
    )
      ? ids
      : null;
  const value =
    typeof quantity === "string" && quantity.trim()
      ? quantity
      : (typeof amount === "number" || typeof amount === "string") &&
          typeof symbol === "string"
        ? `${amount} ${symbol}`
        : null;

  // A custom contract can use the name "transfer" for an unrelated payload.
  if (
    typeof from !== "string" ||
    !from ||
    typeof to !== "string" ||
    !to ||
    Boolean(assets) === Boolean(value) ||
    (memo != null && typeof memo !== "string")
  ) {
    return <JsonViewer value={data} />;
  }

  const assetLinks = assets?.map((id) =>
    account === "atomicassets" || account === "simpleassets" ? (
      <Link key={id} to={`/nft/${account}/${id}`}>
        #{id}
      </Link>
    ) : (
      <span key={id}>#{id}</span>
    ),
  );

  return (
    <>
      <div className="action-transfer">
        <strong>
          {assets
            ? `${assets.length} NFT${assets.length === 1 ? "" : "s"}`
            : value}
        </strong>
        <span>
          From <Link to={`/account/${from}`}>{from}</Link> to{" "}
          <Link to={`/account/${to}`}>{to}</Link>
        </span>
      </div>
      {assetLinks &&
        (assetLinks.length > 3 ? (
          <details>
            <summary>View {assetLinks.length} asset IDs</summary>
            <div className="action-assets">{assetLinks}</div>
          </details>
        ) : (
          <div className="action-assets">{assetLinks}</div>
        ))}
      {typeof memo === "string" &&
        memo &&
        (memo.length > 80 || memo.includes("\n") ? (
          <details>
            <summary>View full memo</summary>
            <div className="action-memo" dir="auto">
              {memo}
            </div>
          </details>
        ) : (
          <div className="action-memo">
            Memo <bdi>{memo}</bdi>
          </div>
        ))}
      {Object.keys(extra).length > 0 && (
        <details>
          <summary>Additional fields</summary>
          <JsonViewer value={extra} />
        </details>
      )}
    </>
  );
}

const TransactionActions = memo(function TransactionActions({
  actions,
}: {
  actions: ChainAction[];
}) {
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  if (!actions.length) return <p>No top-level actions in this transaction.</p>;

  const pageCount = Math.ceil(actions.length / pageSize);
  const current = Math.min(page, pageCount - 1);
  const start = current * pageSize;
  const visible = actions.slice(start, start + pageSize);
  const pagination = pageCount > 1 && (
    <Pagination
      page={current}
      pageCount={pageCount}
      ariaLabel="Action pages"
      onPageChange={(next) => {
        setPage(next);
        top.current?.focus({ preventScroll: true });
        top.current?.scrollIntoView({ block: "start" });
      }}
    />
  );

  return (
    <div ref={top} tabIndex={-1} className="transaction-actions">
      {pagination && (
        <div className="action-paging">
          <span aria-live="polite">
            {start + 1}–{start + visible.length} of {actions.length} actions
          </span>
          {pagination}
        </div>
      )}
      <ol start={start + 1} aria-label="Transaction actions">
        {visible.map((action, index) => (
          <li key={start + index}>
            <div className="action-contract">
              <span className="action-index">#{start + index + 1}</span>
              <Link to={`/account/${action.account}`}>{action.account}</Link>::
              {action.name}
            </div>
            <div className="action-data">
              <ActionData action={action} />
            </div>
            <div className="action-auth">
              Authorization{" "}
              {action.authorization?.length
                ? action.authorization.map(({ actor, permission }) => (
                    <span key={`${actor}@${permission}`}>
                      <Link to={`/account/${actor}`}>{actor}</Link>@{permission}
                    </span>
                  ))
                : action.authorization
                  ? "None"
                  : "Unknown"}
            </div>
          </li>
        ))}
      </ol>
      {pagination}
    </div>
  );
});

export default TransactionActions;
