import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  FileText,
  IndianRupee,
  CheckCircle2,
  Clock,
  Truck,
} from 'lucide-react';
import {
  INVOICE_EXPORT_MAX_IDS,
  filterInvoiceRows,
  humanizeError,
  invoiceDateBounds,
  invoiceKpis,
  invoiceRows,
  money,
  type InvoiceDateRange,
  type InvoiceRow,
  type InvoiceStatus,
  type State,
} from '../../../../packages/shared/src/index';
import { api } from '../api';
import { t } from '../i18n';
import { formatDateShort } from '../utils/format';
import {
  Banner,
  Card,
  EmptyState,
  KpiCard,
  ResetFilterButton,
} from '../components/ui';
import { DatePicker } from '../components/DatePicker';
import { Pagination, usePagination } from '../components/Pagination';

const DATE_RANGES: { value: InvoiceDateRange; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'fy', label: 'This Financial Year' },
  { value: 'custom', label: 'Custom Date' },
];

const STATUS_OPTIONS: { value: 'All' | InvoiceStatus; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Partially Paid', label: 'Partially Paid' },
  { value: 'Unpaid', label: 'Unpaid' },
];

function invoiceStatusChipClass(status: InvoiceStatus, voided: boolean): string {
  if (voided && status !== 'Paid') return 'chip chip-rejected';
  if (status === 'Paid') return 'chip chip-picked-up';
  if (status === 'Partially Paid') return 'chip chip-partial';
  return 'chip chip-due';
}

export default function SalesInvoices({ s }: { s: State }) {
  const nav = useNavigate();
  const [dateRange, setDateRange] = useState<InvoiceDateRange>('fy');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [exportError, setExportError] = useState('');

  const selectAllDesktopRef = useRef<HTMLInputElement>(null);
  const selectAllMobileRef = useRef<HTMLInputElement>(null);

  // One pipeline: all invoice rows -> date filter -> status filter -> displayed rows & KPIs
  const allRows = useMemo(
    () => invoiceRows(s.orders, s.farmers),
    [s.orders, s.farmers],
  );
  const filteredRows = useMemo(
    () =>
      filterInvoiceRows(allRows, dateRange, statusFilter, {
        from: customFrom,
        to: customTo,
      }),
    [allRows, dateRange, statusFilter, customFrom, customTo],
  );
  const kpis = useMemo(() => invoiceKpis(filteredRows), [filteredRows]);

  const filterKey = `${dateRange}|${customFrom}|${customTo}|${statusFilter}`;
  const pager = usePagination(filteredRows, filterKey);

  // Clear selection whenever filters change
  const prevFilterKey = useRef(filterKey);
  useEffect(() => {
    if (prevFilterKey.current !== filterKey) {
      prevFilterKey.current = filterKey;
      setSelectedIds(new Set());
      setExportError('');
    }
  }, [filterKey]);

  const filteredIds = useMemo(() => filteredRows.map((r) => r.id), [filteredRows]);
  const selectedInFilteredCount = useMemo(
    () => filteredIds.filter((id) => selectedIds.has(id)).length,
    [filteredIds, selectedIds],
  );
  const allSelected = filteredRows.length > 0 && selectedInFilteredCount === filteredRows.length;
  const someSelected = selectedInFilteredCount > 0 && selectedInFilteredCount < filteredRows.length;

  useEffect(() => {
    if (selectAllDesktopRef.current) selectAllDesktopRef.current.indeterminate = someSelected;
    if (selectAllMobileRef.current) selectAllMobileRef.current.indeterminate = someSelected;
  }, [someSelected]);

  const activityDates = useMemo(() => new Set(allRows.map((r) => r.day)), [allRows]);
  const bounds = useMemo(
    () => invoiceDateBounds(dateRange, { from: customFrom, to: customTo }),
    [dateRange, customFrom, customTo],
  );

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredIds));
    }
    setExportError('');
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setExportError('');
  }

  function clearSelection() {
    setSelectedIds(new Set());
    setExportError('');
  }

  function resetFilters() {
    setDateRange('fy');
    setCustomFrom('');
    setCustomTo('');
    setStatusFilter('All');
    setSelectedIds(new Set());
    setExportError('');
  }

  async function handleExport(format: 'pdf' | 'xlsx') {
    const targetIds =
      selectedInFilteredCount > 0
        ? filteredRows.filter((r) => selectedIds.has(r.id)).map((r) => r.id)
        : filteredRows.map((r) => r.id);

    if (targetIds.length === 0) return;
    if (targetIds.length > INVOICE_EXPORT_MAX_IDS) {
      setExportError(
        `${t('Export is limited to 200 invoices at a time. Narrow your date range or selection and try again.')} (${targetIds.length})`,
      );
      return;
    }

    setExporting(format);
    setExportError('');
    try {
      const { blob, filename } = await api.exportInvoices(targetIds, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setExportError(humanizeError(e));
    } finally {
      setExporting(null);
    }
  }

  const hasNonDefaultFilters =
    dateRange !== 'fy' || statusFilter !== 'All' || Boolean(customFrom || customTo);

  const exportCount = selectedInFilteredCount > 0 ? selectedInFilteredCount : filteredRows.length;

  const renderStatus = (row: InvoiceRow) => (
    <div className="invoice-status-stack">
      <span className={invoiceStatusChipClass(row.status, row.voided)}>{t(row.status)}</span>
      {row.voided && (
        <span className="chip chip-cancelled">{t(row.orderStatus)}</span>
      )}
    </div>
  );

  return (
    <>
      {exportError && (
        <Banner tone="error" onDismiss={() => setExportError('')}>
          {exportError}
        </Banner>
      )}

      <div className="kpi-grid">
        <KpiCard
          label={t('Total Sales')}
          meta={
            bounds.from && bounds.to
              ? `${formatDateShort(bounds.from)} – ${formatDateShort(bounds.to)}`
              : t('All issued invoices')
          }
          value={money(kpis.totalSales)}
          icon={<IndianRupee size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Amount Paid')}
          meta={t('Received on active invoices')}
          value={money(kpis.amountPaid)}
          icon={<CheckCircle2 size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Amount Due')}
          meta={t('Outstanding collectible balance')}
          value={money(kpis.amountDue)}
          icon={<Clock size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Total Compost Sold')}
          meta={t('Billed quantity on active invoices')}
          value={`${kpis.totalCompostKg.toLocaleString('en-IN')} kg`}
          icon={<Truck size={22} strokeWidth={1.75} />}
        />
      </div>

      <div className="filter-bar invoice-filter-bar">
        <div className="field invoice-filter-field">
          <label htmlFor="inv-date-range">{t('Date range')}</label>
          <select
            id="inv-date-range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as InvoiceDateRange)}
          >
            {DATE_RANGES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.label)}
              </option>
            ))}
          </select>
        </div>

        {dateRange === 'custom' && (
          <>
            <div className="field invoice-filter-field">
              <label htmlFor="inv-from">{t('From')}</label>
              <DatePicker
                id="inv-from"
                value={customFrom}
                onChange={setCustomFrom}
                max={customTo || undefined}
                activityDates={activityDates}
              />
            </div>
            <div className="field invoice-filter-field">
              <label htmlFor="inv-to">{t('To')}</label>
              <DatePicker
                id="inv-to"
                value={customTo}
                onChange={setCustomTo}
                min={customFrom || undefined}
                activityDates={activityDates}
              />
            </div>
          </>
        )}

        <div className="field invoice-filter-field">
          <label htmlFor="inv-status">{t('Status')}</label>
          <select
            id="inv-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | InvoiceStatus)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.label)}
              </option>
            ))}
          </select>
        </div>

        {hasNonDefaultFilters && <ResetFilterButton onClick={resetFilters} />}
      </div>

      <div className="invoice-toolbar">
        <div className="invoice-selection-info">
          <label className="invoice-mobile-select-all">
            <input
              ref={selectAllMobileRef}
              type="checkbox"
              checked={allSelected}
              disabled={filteredRows.length === 0}
              onChange={toggleSelectAll}
              aria-label={t('Select all invoices')}
            />
            <span>{t('Select all')}</span>
          </label>
          {selectedInFilteredCount > 0 && (
            <>
              <span className="tabular invoice-selected-count">
                {selectedInFilteredCount} {t('of')} {filteredRows.length} {t('selected')}
              </span>
              <button type="button" className="btn-ghost btn-sm" onClick={clearSelection}>
                {t('Clear Selection')}
              </button>
            </>
          )}
        </div>
        <div className="invoice-export-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={filteredRows.length === 0 || exporting !== null}
            onClick={() => void handleExport('pdf')}
          >
            <FileText size={16} />
            {exporting === 'pdf'
              ? t('Exporting…')
              : `${t('Export PDF')}${exportCount > 0 ? ` (${exportCount})` : ''}`}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={filteredRows.length === 0 || exporting !== null}
            onClick={() => void handleExport('xlsx')}
          >
            <FileSpreadsheet size={16} />
            {exporting === 'xlsx'
              ? t('Exporting…')
              : `${t('Export Excel')}${exportCount > 0 ? ` (${exportCount})` : ''}`}
          </button>
        </div>
      </div>

      <Card flush>
        {filteredRows.length === 0 ? (
          <EmptyState
            title={t('No invoices match your filters.')}
            description={
              hasNonDefaultFilters
                ? t('Try changing the date range or status filter.')
                : t('Invoices appear here once orders are picked up.')
            }
            action={
              hasNonDefaultFilters ? (
                <ResetFilterButton onClick={resetFilters} />
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '44px' }}>
                      <input
                        ref={selectAllDesktopRef}
                        type="checkbox"
                        className="row-checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label={t('Select all invoices')}
                      />
                    </th>
                    <th>{t('Date')}</th>
                    <th>{t('Invoice Number')}</th>
                    <th>{t('Party Name')}</th>
                    <th>{t('Amount')}</th>
                    <th>{t('Payment Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((row) => {
                    const checked = selectedIds.has(row.id);
                    return (
                      <tr
                        key={row.id}
                        className={`row-clickable ${checked ? 'row-selected' : ''}`}
                        tabIndex={0}
                        onClick={() => nav(`/invoice/${row.orderId}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            nav(`/invoice/${row.orderId}`);
                          }
                        }}
                      >
                        <td
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            className="row-checkbox"
                            checked={checked}
                            onChange={() => toggleRow(row.id)}
                            aria-label={`${t('Select')} ${row.invoiceNumber}`}
                          />
                        </td>
                        <td className="tabular nowrap-col">{formatDateShort(row.day)}</td>
                        <td className="tabular nowrap-col">
                          <strong>{row.invoiceNumber}</strong>
                        </td>
                        <td>
                          <strong>{row.partyName}</strong>
                          <small className="tabular" style={{ display: 'block' }}>
                            {row.orderNumber}
                          </small>
                        </td>
                        <td>
                          <div className="amount-cell">
                            <strong className="tabular">{money(row.amount)}</strong>
                            {row.balance > 0 && (
                              <small className="tabular">
                                {t('Balance')}: {money(row.balance)}
                              </small>
                            )}
                          </div>
                        </td>
                        <td>{renderStatus(row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-list">
              {pager.pageItems.map((row) => {
                const checked = selectedIds.has(row.id);
                return (
                  <div
                    key={row.id}
                    className={`list-row invoice-mobile-row ${checked ? 'row-selected' : ''}`}
                    role="link"
                    tabIndex={0}
                    onClick={() => nav(`/invoice/${row.orderId}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        nav(`/invoice/${row.orderId}`);
                      }
                    }}
                  >
                    <input
                      type="checkbox"
                      className="row-checkbox"
                      checked={checked}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      onChange={() => toggleRow(row.id)}
                      aria-label={`${t('Select')} ${row.invoiceNumber}`}
                    />
                    <div className="list-row-main">
                      <span className="list-row-title">{row.partyName}</span>
                      <span className="list-row-sub tabular">
                        {row.invoiceNumber} · {row.orderNumber} · {formatDateShort(row.day)}
                      </span>
                      {renderStatus(row)}
                    </div>
                    <div className="list-row-end">
                      <strong className="tabular">{money(row.amount)}</strong>
                      {row.balance > 0 && (
                        <small className="tabular">
                          {t('Balance')}: {money(row.balance)}
                        </small>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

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
        )}
      </Card>
    </>
  );
}
