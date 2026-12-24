import { Link } from "react-router";

import JsonViewer from "../../ui/JsonViewer";
import type { Transfer } from "./parse-transfer";

export function TransferDetails({
  transfer,
  inline = false,
}: {
  transfer: Transfer;
  inline?: boolean;
}) {
  const { account, assets, memo, extra } = transfer;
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
      {assetLinks &&
        (!inline && assetLinks.length > 3 ? (
          <details>
            <summary>View {assetLinks.length} asset IDs</summary>
            <div className="action-assets">{assetLinks}</div>
          </details>
        ) : (
          <div className="action-assets">{assetLinks}</div>
        ))}
      {typeof memo === "string" &&
        memo &&
        (!inline && (memo.length > 80 || memo.includes("\n")) ? (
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
      {Object.keys(extra).length > 0 &&
        (inline ? (
          <JsonViewer value={extra} />
        ) : (
          <details>
            <summary>Additional fields</summary>
            <JsonViewer value={extra} />
          </details>
        ))}
    </>
  );
}
