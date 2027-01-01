import type { ReactNode } from 'react';
import { EmptyState } from './ui';
import { DEFAULT_PAGE_SIZE, Pagination, usePagination } from './Pagination';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  width?: string;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  mobileRow,
  onRowClick,
  emptyTitle,
  emptyDescription,
  emptyAction,
  pageSize = DEFAULT_PAGE_SIZE,
  resetKey = '',
}: {
  rows: T[];
  columns: Column<T>[];
  mobileRow: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  pageSize?: number;
  resetKey?: string;
}) {
  const pager = usePagination(rows, resetKey, pageSize);

  if (!rows.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.map((row) => (
              <tr
                key={row.id}
                className={onRowClick ? 'row-clickable' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={() => onRowClick?.(row)}
                onKeyDown={(e) => {
                  if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onRowClick(row);
                  }
                }}
              >
                {columns.map((col) => (
                  <td key={col.key}>{col.render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mobile-list">{pager.pageItems.map((row) => mobileRow(row))}</div>

      <Pagination
        page={pager.page}
        pageSize={pager.pageSize}
        total={pager.total}
        totalPages={pager.totalPages}
        start={pager.start}
        end={pager.end}
        onPageChange={pager.setPage}
        onPageSizeChange={pager.setPageSize}
      />
    </>
  );
}
