import { use, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import DisplayActionData from "../../../../app/components/blockchain/action/display-action-data";
import config from "../../../../app/config";
import { SocketContext } from "../../../../app/contexts/socket-context";
import { getShortTrxId } from "../../../../app/utilities/transaction";

const Transactions = () => {
  const socket = use(SocketContext);
  const nextRowRef = useRef(0);
  const [transactions, setTransactions] = useState([]);
  const [status, setStatus] = useState("started");

  useEffect(() => {
    if (config.network_type === "localnet" || !socket || status === "paused")
      return;
    const join = () => socket.emit("join", "transactions");
    const onTransactions = (recentTransactions) => {
      if (!Array.isArray(recentTransactions)) return;
      const batch = recentTransactions.slice(0, 20).map((transaction) => ({
        ...transaction,
        rowId: nextRowRef.current++,
      }));
      setTransactions((transactions) =>
        [...batch, ...transactions].slice(0, 20),
      );
    };
    socket.on("connect", join);
    socket.on("transactions", onTransactions);
    if (socket.connected) join();
    return () => {
      socket.off("connect", join);
      socket.off("transactions", onTransactions);
      if (socket.connected) socket.emit("leave", "transactions");
    };
  }, [socket, status]);

  const itemsPerPage = 20;

  const currentItems = useMemo(
    () => transactions.slice(0, itemsPerPage),
    [itemsPerPage, transactions],
  );

  const toggleStatus = () => {
    setStatus((status) => {
      return status === "paused" ? "started" : "paused";
    });
  };

  return (
    <>
      <div>
        <button
          type="button"
          className={`more_btn ${
            status === "started" ? "btn-primary" : "btn-success"
          } `}
          onClick={() => toggleStatus()}
          style={{
            marginBottom: "10px",
            padding: "5px 0",
            width: "100px",
            cursor: "pointer",
          }}
        >
          {status === "started" ? "Pause" : "Play"}
        </button>
        &nbsp; <label style={{ color: "#CDCDCD" }}>Live WAX Transactions</label>
      </div>
      <table>
        <thead>
          <tr>
            <th style={{ width: "10%" }}>TX ID</th>
            <th style={{ width: "10%" }}>Account</th>
            <th style={{ width: "10%" }}>Action</th>
            <th style={{ width: "70%" }}>Data</th>
          </tr>
        </thead>
        <tbody>
          {!currentItems.length ? (
            <>
              <tr>
                <td colSpan={4}>Loading live transactions...</td>
              </tr>
            </>
          ) : null}

          {currentItems.map((transaction) => (
            <tr key={transaction.rowId}>
              <td style={{ width: "10%" }}>
                {transaction.trx && transaction.trx.id ? (
                  <Link to={`/transaction/${transaction.trx.id}`}>
                    {getShortTrxId(transaction.trx.id)}
                  </Link>
                ) : (
                  ""
                )}
              </td>
              <td style={{ width: "10%" }}>
                {transaction.trx &&
                transaction.trx.transaction &&
                transaction.trx.transaction.actions[0] ? (
                  <Link
                    to={`/account/${transaction.trx.transaction.actions[0].account}`}
                  >
                    {transaction.trx.transaction.actions[0].account}
                  </Link>
                ) : null}
              </td>
              <td style={{ width: "10%" }}>
                {transaction.trx &&
                  transaction.trx.transaction &&
                  transaction.trx.transaction.actions[0].name}
              </td>
              <td style={{ width: "70%" }}>
                {transaction.trx &&
                transaction.trx.transaction &&
                transaction.trx.transaction.actions[0] ? (
                  <DisplayActionData
                    action={transaction.trx.transaction.actions[0]}
                  />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

export default Transactions;
