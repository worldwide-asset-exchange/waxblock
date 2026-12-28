import { useMemo, useState } from "react";
import { Link } from "react-router";

import { LoadingRows } from "../../../app/components/table-parts";
import Pagination from "../../../app/components/ui/Pagination";
import ScrollableTable from "../../../app/components/ui/ScrollableTable";
import config from "../../../app/config";
import { useTranslation } from "../../../app/i18n";
import { formatTimestamp } from "../../../app/utilities/date";
import { tokenFormat } from "../../../app/utilities/format";

const PAGE_SIZE = 100;

type NameBid = {
  newname: string;
  high_bidder: string;
  high_bid: number;
  last_bid_time: string;
};

type NameBidsTableProps = {
  bids: NameBid[] | null;
  wrapped?: boolean;
  paginated?: boolean;
  amountAbs?: boolean;
};

const NameBidsTableBody = ({
  bids,
  wrapped = false,
  paginated = false,
  amountAbs = false,
}: NameBidsTableProps) => {
  const { t } = useTranslation();

  const [page, setPage] = useState(0);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const pageCount = bids ? Math.ceil(bids.length / PAGE_SIZE) : 0;

  const visibleBids = useMemo(() => {
    if (!bids) return null;
    if (paginated) {
      const start = page * PAGE_SIZE;
      return bids.slice(start, start + PAGE_SIZE);
    }
    return bids.slice(0, visibleCount);
  }, [bids, page, paginated, visibleCount]);

  const table = (
    <table>
      <thead>
        <tr>
          <th>{t("common.name")}</th>
          <th>{t("namebids.bidder")}</th>
          <th>{t("namebids.amountIn", { symbol: config.token_symbol })}</th>
          <th>{t("namebids.bidTime")}</th>
        </tr>
      </thead>
      <tbody>
        {!bids && <LoadingRows columns={4} />}
        {visibleBids?.map((bid) => (
          <tr key={`${bid.newname}-${bid.high_bidder}-${bid.last_bid_time}`}>
            <td>{bid.newname}</td>
            <td>
              <Link to={`/account/${bid.high_bidder}`}>{bid.high_bidder}</Link>
            </td>
            <td>
              {tokenFormat(
                (amountAbs ? Math.abs(bid.high_bid) : bid.high_bid) /
                  Math.pow(10, config.token_precision),
              )}
            </td>
            <td>
              {formatTimestamp(bid.last_bid_time, "MMM dd yyyy, HH:mm:ss")}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const footer = paginated ? (
    <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
  ) : bids && visibleCount < bids.length ? (
    <div style={{ textAlign: "center" }}>
      <button
        type="button"
        className="more_btn"
        onClick={() => {
          setVisibleCount((count) => count + PAGE_SIZE);
        }}
      >
        {t("common.viewMore")}
      </button>
    </div>
  ) : null;

  if (wrapped) {
    return (
      <div className="table_row">
        <ScrollableTable
          label={t("namebids.currentBids")}
          className="table_row_inner"
        >
          {table}
          {footer}
        </ScrollableTable>
      </div>
    );
  }

  return (
    <>
      {table}
      {footer}
    </>
  );
};

const NameBidsTable = (props: NameBidsTableProps) => {
  const bidsKey = props.bids
    ? `${props.bids.length}:${props.bids[0]?.newname}:${props.bids[props.bids.length - 1]?.newname}`
    : "loading";

  return <NameBidsTableBody key={bidsKey} {...props} />;
};

export default NameBidsTable;
