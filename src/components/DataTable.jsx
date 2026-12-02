import { Inbox } from 'lucide-react'

export default function DataTable({ columns, emptyText = 'Sin registros', rows }) {
  return (
    <div className="table-wrap">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  className="px-5 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400"
                  key={column.key}
                  scope="col"
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {rows.length ? (
              rows.map((row) => (
                <tr className="data-row align-top" key={row.id}>
                  {columns.map((column) => (
                    <td
                      className="px-5 py-4 text-sm text-slate-700 dark:text-slate-200"
                      key={column.key}
                    >
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  colSpan={columns.length}
                >
                  <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    <Inbox className="h-5 w-5" />
                  </span>
                  <span className="block font-medium">{emptyText}</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
