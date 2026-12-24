import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { createSearchParams, useNavigate, useSearchParams } from "react-router";

import AutocompleteInput, {
  AutocompleteItem,
} from "../../../app/components/ui/AutocompleteInput";
import config from "../../../app/config";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";

const ContractTables = ({ accountAbi }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tableParams, setTableParams] = useState(() => ({
    code: searchParams.get("code") || accountAbi.account_name,
    scope: searchParams.get("scope") || accountAbi.account_name,
    table: searchParams.get("table") || accountAbi.abi.tables[0]?.name,
    lower_bound: searchParams.get("lower_bound") || "",
    upper_bound: searchParams.get("upper_bound") || "",
    limit: searchParams.get("limit") || 10,
    reverse: false,
  }));

  const activeTable = useMemo(() => {
    const table = accountAbi.abi.tables.find(
      (table) => table.name === tableParams.table,
    );
    return (
      table ?? (accountAbi.abi.tables[0] ? accountAbi.abi.tables[0] : null)
    );
  }, [accountAbi, tableParams.table]);

  useEffect(() => {
    void navigate(
      {
        search: `?${createSearchParams({ ...tableParams, limit: String(tableParams.limit), reverse: String(tableParams.reverse) }).toString()}`,
        hash: "contract-tables",
      },
      { replace: true },
    );
  }, [navigate, tableParams]);
  const { data, refetch, fetchNextPage, hasNextPage, isFetching } =
    useInfiniteQuery({
      queryKey: ["contractTable", config.endpoints.default, tableParams],
      initialPageParam: tableParams.lower_bound,
      queryFn: ({ pageParam }) =>
        BlockchainApiManager.getTableRows({
          ...tableParams,
          lower_bound: pageParam,
        }),
      getNextPageParam: (last) =>
        last.more && last.next_key ? last.next_key : undefined,
    });
  const rows = useMemo(
    // Arbitrary contract tables do not always expose their primary key.
    () =>
      data?.pages.flatMap((page, i) =>
        page.rows.map((row, offset) => ({
          row,
          key: row.id ?? `page:${data.pageParams[i]}:${offset}`,
        })),
      ) ?? [],
    [data],
  );

  const [items, setItems] = useState<AutocompleteItem[]>([]);

  useEffect(() => {
    //if (tableParams.scope === "") return;

    const search_scope = tableParams.scope.toLowerCase();

    const timeoutId = setTimeout(() => {
      BlockchainApiManager.getTableByScope({
        code: tableParams.code,
        table: tableParams.table,
        lower_bound: search_scope,
        upper_bound: search_scope.padEnd(12, "z"),
        limit: 10,
      }).then((res) => {
        setItems(res.rows.map((row) => ({ value: row.scope })));
      });
    }, 200);

    return () => clearTimeout(timeoutId);
  }, [tableParams.code, tableParams.scope, tableParams.table]);

  return (
    <>
      <h3>Select Table</h3>
      {accountAbi.abi.tables.map((table) => (
        <button
          type="button"
          className={`more_btn ${
            activeTable?.name === table.name ? "active" : ""
          }`}
          style={{
            marginBottom: "10px",
            padding: "10px",
            width: "auto",
            cursor: "pointer",
            marginRight: "10px",
            fontSize: "12px",
            lineHeight: "14px",
            background:
              activeTable?.name === table.name ? "#7D70F6" : "#404047",
            textTransform: "none",
          }}
          key={table.name}
          onClick={() => {
            setTableParams({
              ...tableParams,
              table: table.name,
              scope: accountAbi.account_name,
            });
          }}
        >
          {table.name}
        </button>
      ))}
      <div className="mid_sec">
        <div className="form_sec" style={{ width: "100%" }}>
          <div className="form_box active">
            <h3>Enter Parameters</h3>
            <form>
              <div className="field_row">
                <div className="field_col">
                  <label htmlFor="dropdownContractTablesScopeSearch">
                    Scope
                  </label>
                  <AutocompleteInput
                    id="dropdownContractTablesScopeSearch"
                    name="dropdownContractTablesScopeSearch"
                    placeholder="Scope"
                    value={tableParams.scope}
                    items={items}
                    defaultItems={[{ value: accountAbi.account_name }]}
                    showDefaultItems
                    onValueChange={(value) =>
                      setTableParams({
                        ...tableParams,
                        scope: value,
                      })
                    }
                    onSelect={(item) =>
                      setTableParams({
                        ...tableParams,
                        scope: item.value,
                      })
                    }
                  />
                </div>
                <div className="field_col">
                  <label htmlFor="lower-bound">Lower Bound</label>
                  <input
                    id="lower-bound"
                    type="text"
                    placeholder="Lower Bound"
                    value={tableParams.lower_bound}
                    onChange={(event) =>
                      setTableParams({
                        ...tableParams,
                        lower_bound: event.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="field_row">
                <div className="field_col">
                  <label htmlFor="upper-bound">Upper Bound</label>
                  <input
                    id="upper-bound"
                    type="text"
                    placeholder="Upper Bound"
                    value={tableParams.upper_bound}
                    onChange={(event) =>
                      setTableParams({
                        ...tableParams,
                        upper_bound: event.target.value,
                      })
                    }
                  />
                </div>
                <div className="field_col">
                  <label htmlFor="limit">Limit</label>
                  <input
                    id="limit"
                    type="text"
                    placeholder="Limit"
                    value={tableParams.limit}
                    onChange={(event) =>
                      setTableParams({
                        ...tableParams,
                        limit: event.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="field_row">
                <div className="field_col">
                  <div
                    className="checkbox"
                    //style={{ display: "inline-flex" }}
                  >
                    <input
                      type="checkbox"
                      name="transfer"
                      className="check_input"
                      id="reverse-table-order"
                      //style={{ marginTop: "-10px" }}
                      checked={tableParams.reverse}
                      onChange={() =>
                        setTableParams({
                          ...tableParams,
                          reverse: !tableParams.reverse,
                        })
                      }
                    />
                    &nbsp;
                    <label
                      className="check_label"
                      htmlFor="reverse-table-order"
                      style={{ cursor: "pointer" }}
                    >
                      Reverse
                    </label>
                  </div>
                </div>
              </div>
              <div className="field_row">
                <div className="field_col">
                  <input
                    type="button"
                    value="Refresh"
                    onClick={() => void refetch()}
                  />
                </div>
              </div>
            </form>
            <h3>Table Result</h3>
            {rows.length ? (
              <>
                <div className="table-wrapper" style={{ overflowX: "auto" }}>
                  <table className="large">
                    <thead>
                      <tr>
                        <th>#</th>
                        {Object.keys(rows[0].row).map((header) => (
                          <th key={header}>{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ row, key }, rowIndex) => (
                        <tr key={key}>
                          <td>{rowIndex + 1}</td>
                          {Object.keys(row).map((rowKey) => (
                            <td key={rowKey}>
                              {typeof row[rowKey] === "object"
                                ? JSON.stringify(row[rowKey])
                                : row[rowKey]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {hasNextPage ? (
                  <div style={{ textAlign: "center", marginTop: "10px" }}>
                    <button
                      type="button"
                      className="more_btn"
                      onClick={() => {
                        if (!isFetching) void fetchNextPage();
                      }}
                    >
                      view more
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <p>No Data</p>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default ContractTables;
