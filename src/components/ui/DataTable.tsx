import type { ReactNode } from 'react';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
}

/** Tabela semântica sobre pergaminho (rola horizontalmente em telas estreitas). */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  caption: string;
  empty?: ReactNode;
}) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm text-ink">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-parchment-2">
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className="border-b-2 border-ink-soft px-3 py-2 font-display font-bold"
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-parchment-3 odd:bg-paper-soft">
              {columns.map((c) => (
                <td key={c.key} className={c.className ?? 'px-3 py-2 align-middle'}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
