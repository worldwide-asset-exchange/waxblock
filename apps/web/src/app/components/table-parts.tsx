import Skeleton from "react-loading-skeleton";

export function TableHead({ columns }: { columns: string[] }) {
  return (
    <thead>
      <tr>
        {columns.map((column) => (
          <th key={column} scope="col">
            {column}
          </th>
        ))}
      </tr>
    </thead>
  );
}
export function LoadingRows({ columns }: { columns: number }) {
  const cells = Array.from({ length: columns }, (_, i) => i);
  return [1, 2, 3, 4, 5].map((slot) => (
    <tr key={slot}>
      {cells.map((column) => (
        <td key={column}>
          <Skeleton />
        </td>
      ))}
    </tr>
  ));
}
