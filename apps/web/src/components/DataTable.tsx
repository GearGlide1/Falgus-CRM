import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '../i18n';
import { EmptyState } from './ui';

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
  pageSize = 12,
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
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  const total = rows.length;
  const maxPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  const safePage = Math.min(page, maxPage);
  const start = safePage * pageSize;
  const slice = rows.slice(start, start + pageSize);

  if (!total) {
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
            {slice.map((row) => (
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

      <div className="mobile-list">{slice.map((row) => mobileRow(row))}</div>

      <div className="table-footer">
        <span className="tabular">
          {t('Showing')} {start + 1}–{Math.min(start + pageSize, total)} {t('of')} {total}
        </span>
        <div className="pager">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            aria-label={t('Previous page')}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            disabled={safePage >= maxPage}
            onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
            aria-label={t('Next page')}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </>
  );
}
