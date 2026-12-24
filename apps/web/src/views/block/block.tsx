import { Tabs } from "@base-ui/react/tabs";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import {
  DetailSummary,
  Fact,
  LookupState,
} from "../../app/components/blockchain/detail-summary";
import { useEffect, useMemo, useState } from "react";
import { getShortTrxId } from "../../app/utilities/transaction";
import { diffSeconds, formatTimestamp } from "../../app/utilities/date";

const Block = () => {
  const [now, setNow] = useState(() => new Date());
  const params = useParams();
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const activeTab = hash === "#raw" ? "raw" : "transactions";

  const {
    error,
    isPending,
    refetch,
    data: block,
  } = useQuery({
    queryKey: [`block`, params.id],
    queryFn: () => BlockchainApiManager.getBlock(params.id),
    enabled: Boolean(params.id),
  });

  const rawBlock = useMemo(
    () =>
      activeTab === "raw" && block ? JSON.stringify(block, null, 2) : null,
    [activeTab, block],
  );

  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(intervalId);
  }, []);

  const elapsedSeconds = block?.timestamp
    ? diffSeconds(block.timestamp, now)
    : null;
  const isPendingIrreversibility =
    elapsedSeconds !== null && elapsedSeconds <= 180;
  const timeLeft = isPendingIrreversibility
    ? Math.max(0, 180 - elapsedSeconds)
    : null;

  if (
    !params.id ||
    !block?.id ||
    !block.block_num ||
    !Array.isArray(block.transactions)
  ) {
    return (
      <LookupState
        kind="Block"
        id={params.id}
        error={error}
        loading={isPending}
        retry={refetch}
      />
    );
  }

  const number = Number(block.block_num);
  const transactions = block.transactions.map((entry) => ({
    id: typeof entry.trx === "string" ? entry.trx : entry.trx?.id,
    expiration: entry.trx?.transaction?.expiration,
    cpu: entry.cpu_usage_us,
    net: entry.net_usage_words,
    actions: entry.trx?.transaction?.actions?.length,
  }));

  // ID-only receipts have no action list. Do not report a partial sum as a total.
  const total = (field: "actions" | "cpu" | "net") =>
    transactions.reduce((sum, row) => sum + Number(row[field] ?? NaN), 0);
  const cpu = total("cpu");
  const net = total("net");
  const actions = total("actions");

  return (
    <>
      <Helmet>
        <title>{params.id} | Block - WAX Explorer</title>
      </Helmet>
      <DetailSummary
        kind="Block"
        title={`Block #${number.toLocaleString()}`}
        id={block.id}
        timestamp={block.timestamp}
        metrics={
          <>
            <Fact label="CPU usage">
              {Number.isFinite(cpu) ? `${cpu.toLocaleString()} µs` : null}
            </Fact>
            <Fact label="NET usage">
              {Number.isFinite(net)
                ? `${(net * 8).toLocaleString()} bytes`
                : null}
            </Fact>
            {number > 1 && (
              <Fact label="Previous block">
                <Link to={`/block/${number - 1}`}>
                  {(number - 1).toLocaleString()}
                </Link>
              </Fact>
            )}
            <Fact label="Next block">
              <Link to={`/block/${number + 1}`}>
                {(number + 1).toLocaleString()}
              </Link>
            </Fact>
          </>
        }
      >
        <dl className="chain-facts">
          <Fact label="Finality">
            {!Number.isFinite(elapsedSeconds)
              ? "Unknown"
              : isPendingIrreversibility
                ? `Pending (${timeLeft}s)`
                : "Irreversible"}
          </Fact>
          <Fact label="Producer">
            {block.producer ? (
              <Link to={`/account/${block.producer}`}>{block.producer}</Link>
            ) : null}
          </Fact>
          <Fact label="Transactions">{transactions.length}</Fact>
          <Fact label="Actions">
            {Number.isFinite(actions) ? actions : null}
          </Fact>
        </dl>
      </DetailSummary>

      <Tabs.Root
        className="cont_sec tab_sec block_detail"
        value={activeTab}
        onValueChange={(tab) => navigate({ search, hash: `#${tab}` })}
      >
        <h2>Block details</h2>

        <Tabs.List className="block_tabs" aria-label="Block activity">
          <Tabs.Tab value="transactions">Transactions</Tabs.Tab>
          <Tabs.Tab value="raw">Raw</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="transactions" className="tab transactions active">
          {transactions.length === 0 ? (
            <p>No transactions in this block.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>TX ID</th>
                  <th>Expiration</th>
                  <th>CPU Usage</th>
                  <th>NET Usage</th>
                  <th>Number of Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction, index) => (
                  <tr key={index}>
                    <td>
                      {transaction.id ? (
                        <Link to={`/transaction/${transaction.id}`}>
                          {getShortTrxId(transaction.id)}
                        </Link>
                      ) : (
                        "Unknown"
                      )}
                    </td>
                    <td>
                      {formatTimestamp(
                        transaction.expiration,
                        "MMM dd yyyy, HH:mm:ss 'UTC'",
                        true,
                      ) || "N/A"}
                    </td>
                    <td>
                      {transaction.cpu != null
                        ? `${transaction.cpu} µs`
                        : "Unknown"}
                    </td>
                    <td>
                      {transaction.net != null
                        ? `${transaction.net * 8} bytes`
                        : "Unknown"}
                    </td>
                    <td>{transaction.actions ?? "Unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="raw" className="tab raw active">
          <pre>{rawBlock}</pre>
        </Tabs.Panel>
      </Tabs.Root>
    </>
  );
};

export default Block;
