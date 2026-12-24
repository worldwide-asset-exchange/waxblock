import { Link } from "react-router";

import { LoadingRows } from "../../../../../app/components/table-parts";

export default function Ranking({
  rows,
  label,
  format,
}: {
  rows: [string, number][];
  label: string;
  format: (value: number) => string;
}) {
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Account</th>
            <th>{label}</th>
          </tr>
        </thead>
        <tbody>
          {!rows && <LoadingRows columns={3} />}
          {rows &&
            rows.map((row, index) => (
              <tr key={row[0]}>
                <td>{index + 1}</td>
                <td>
                  <Link to={`/account/${row[0]}`}>{row[0]}</Link>
                </td>
                <td> {format(row[1])}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </>
  );
}
