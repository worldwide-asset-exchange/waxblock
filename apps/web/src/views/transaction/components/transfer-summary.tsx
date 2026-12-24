import { Link } from "react-router";
import type { HyperionAction } from "../../../app/types/blockchain";
import { Fact } from "../../../app/components/blockchain/detail-summary";

export default function TransferSummary({
  actions,
}: {
  actions: HyperionAction["act"][];
}) {
  const transfers = actions.flatMap((action) => {
    if (action?.name !== "transfer") return [];
    const { from, to, quantity, amount, symbol, asset_ids, memo } =
      action.data ?? {};
    if (typeof from !== "string" || typeof to !== "string") return [];
    const value =
      typeof quantity === "string"
        ? quantity
        : (typeof amount === "number" || typeof amount === "string") &&
            typeof symbol === "string"
          ? `${amount} ${symbol}`
          : Array.isArray(asset_ids)
            ? `${asset_ids.length} NFT${asset_ids.length === 1 ? "" : "s"}`
            : undefined;
    return [{ from, to, value, memo, contract: action.account }];
  });

  if (!transfers.length) return null;

  const rows = transfers.map(({ from, to, value, memo, contract }, index) => (
    <dl
      key={index}
      className="chain-facts chain-transfer"
      aria-label="Transfer"
    >
      <Fact label="Amount">{value}</Fact>
      <Fact label="From">
        <Link to={`/account/${from}`}>{from}</Link>
      </Fact>
      <Fact label="To">
        <Link to={`/account/${to}`}>{to}</Link>
      </Fact>
      <Fact label="Contract">
        <Link to={`/account/${contract}`}>{contract}</Link>
      </Fact>
      {typeof memo === "string" && memo && (
        <div className="chain-memo">
          <dt>Memo</dt>
          <dd>
            {memo.length > 80 || memo.includes("\n") ? (
              <details>
                <summary>View full memo</summary>
                <div dir="auto">{memo}</div>
              </details>
            ) : (
              <bdi>{memo}</bdi>
            )}
          </dd>
        </div>
      )}
    </dl>
  ));

  return (
    <div className="chain-transfers">
      {rows[0]}
      {rows.length > 1 && (
        <details>
          <summary>
            {rows.length - 1} more{" "}
            {rows.length === 2 ? "transfer" : "transfers"}
          </summary>
          {rows.slice(1)}
        </details>
      )}
    </div>
  );
}
