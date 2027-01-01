import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '../i18n';

export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function getVisiblePages(current: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');

  pages.push(totalPages);
  return pages;
}

export function usePagination<T>(items: T[], resetKey = '', initialPageSize = DEFAULT_PAGE_SIZE) {
  const [state, setState] = useState<{ page: number; pageSize: number; key: string }>({
    page: 1,
    pageSize: initialPageSize,
    key: resetKey,
  });

  // Reset to page 1 automatically when search/filter/sort resetKey changes
  const activePage = state.key === resetKey ? state.page : 1;
  const pageSize = state.pageSize;

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, activePage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, total);

  const pageItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex],
  );

  const setPage = (next: number) => {
    const clamped = Math.min(Math.max(1, next), totalPages);
    setState({ page: clamped, pageSize, key: resetKey });
  };

  const setPageSize = (nextSize: number) => {
    setState({ page: 1, pageSize: nextSize, key: resetKey });
  };

  return {
    page: safePage,
    pageSize,
    total,
    totalPages,
    start: total === 0 ? 0 : startIndex + 1,
    end: endIndex,
    pageItems,
    setPage,
    setPageSize,
  };
}

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  start,
  end,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  start: number;
  end: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  // Hide pagination controls when total <= 10 records and default size is active
  if (total <= DEFAULT_PAGE_SIZE && pageSize === DEFAULT_PAGE_SIZE) return null;
  if (total === 0) return null;

  const pages = getVisiblePages(page, totalPages);

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page || nextPage < 1 || nextPage > totalPages) return;
    onPageChange(nextPage);
    const card = barRef.current?.closest('.card');
    if (card) {
      const rect = card.getBoundingClientRect();
      if (rect.top < 0) {
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <div ref={barRef} className="pagination-bar" role="navigation" aria-label={t('Pagination')}>
      <div className="pagination-meta">
        <span className="pagination-range tabular">
          {t('Showing')} {start}–{end} {t('of')} {total} {t('records')}
        </span>
        <label className="pagination-size">
          <span className="sr-only">{t('Records per page')}</span>
          <select
            aria-label={t('Records per page')}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size} / {t('page')}
              </option>
            ))}
          </select>
        </label>
      </div>

      {totalPages > 1 && (
        <div className="pagination-controls">
          <button
            type="button"
            className="page-btn page-nav-btn"
            disabled={page <= 1}
            onClick={() => handlePageChange(page - 1)}
            aria-label={t('Previous page')}
          >
            <ChevronLeft size={16} strokeWidth={1.75} />
            <span className="page-nav-label">{t('Previous')}</span>
          </button>

          <div className="page-numbers">
            {pages.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`e-${idx}`} className="page-ellipsis" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`page-btn page-num-btn tabular ${item === page ? 'active' : ''}`}
                  aria-current={item === page ? 'page' : undefined}
                  aria-label={`${t('Page')} ${item}`}
                  onClick={() => handlePageChange(item)}
                >
                  {item}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            className="page-btn page-nav-btn"
            disabled={page >= totalPages}
            onClick={() => handlePageChange(page + 1)}
            aria-label={t('Next page')}
          >
            <span className="page-nav-label">{t('Next')}</span>
            <ChevronRight size={16} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  );
}
