import { Form } from '../components/Form';
import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Phone, MessageSquare, Pencil, ChevronRight } from 'lucide-react';
import {
  due,
  humanizeError,
  isRejectedStatus,
  money,
  normalizeMobile,
  type Command,
  type Farmer,
  type State,
  type User,
} from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatDateShort } from '../utils/format';
import { DataTable, type Column } from '../components/DataTable';
import { Pagination, usePagination } from '../components/Pagination';
import {
  Avatar,
  Banner,
  Card,
  PageHeader,
  Sheet,
  StatusChip,
  getOrderAmountDisplay, ResetFilterButton,
} from '../components/ui';

export function FarmersListPage({ s, user }: { s: State; user: User }) {
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [rep, setRep] = useState('All');
  const orderCounts = new Map<string, number>();
  for (const order of s.orders) orderCounts.set(order.farmerId, (orderCounts.get(order.farmerId) || 0) + 1);
  const userNames = new Map(s.users.map((person) => [person.id, person.name]));

  const list = s.farmers.filter(f => rep === 'All' || f.by === rep).filter((f) =>
    `${f.name} ${f.mobile} ${f.village} ${f.district}`
      .toLowerCase()
      .includes(debouncedSearch.toLowerCase()),
  );

  const columns: Column<Farmer>[] = [
    {
      key: 'name',
      header: t('Farmer'),
      render: (f) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name={f.name} size="sm" />
          <strong style={{ overflowWrap: 'anywhere' }}>{f.name}</strong>
        </div>
      ),
    },
    { key: 'rep', header: t('Sales rep'), render: f => userNames.get(f.by) || user.name },
    { key: 'village', header: t('Village'), render: (f) => f.village },
    { key: 'district', header: t('District'), render: (f) => f.district || '—' },
    {
      key: 'mobile',
      header: t('Mobile'),
      render: (f) => <span className="tabular">{f.mobile}</span>,
    },
    {
      key: 'orders',
      header: t('Orders'),
      render: (f) => (
        <span className="tabular">
          {orderCounts.get(f.id) || 0}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('Farmers')}
        meta={<span>{t(user.role === 'Sales' ? 'My book' : 'All farmers')} · {user.name}</span>}
        action={
          user.role !== 'Ops' ? (
            <Link to="/add-farmer" className="btn primary">
              <Plus size={16} />
              {t('Add farmer')}
            </Link>
          ) : undefined
        }
      />

      {user.role !== 'Sales' && <div className="field"><label htmlFor="farmers-rep">{t('Sales rep')}</label><select id="farmers-rep" value={rep} onChange={e => setRep(e.target.value)}><option value="All">{t('All farmers')}</option>{s.users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>}
      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input
            aria-label={t('Search farmers')}
            placeholder={t('Search farmers')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {search && <ResetFilterButton onClick={() => setSearch('')} />}
      </div>

      <Card flush>
        <DataTable
          rows={list}
          columns={columns}
          resetKey={`${search}-${rep}`}
          onRowClick={(f) => nav(`/farmer/${f.id}`)}
          emptyTitle={search ? `${t('No farmers match')}: ${search}` : t('No farmers yet.')}
          mobileRow={(f) => (
            <Link className="list-row" key={f.id} to={`/farmer/${f.id}`}>
              <Avatar name={f.name} size="sm" />
              <div className="list-row-main">
                <span className="list-row-title">{f.name}</span>
                <span className="list-row-sub">
                  {f.village} · {f.mobile}
                </span>
              </div>
              <ChevronRight size={16} color="var(--text-muted)" />
            </Link>
          )}
        />
      </Card>
    </>
  );
}

export function FarmerDetailPage({
  f,
  s,
  run,
}: {
  f: Farmer;
  s: State;
  run: (c: Command) => Promise<string | undefined>;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const orders = s.orders.filter((o) => o.farmerId === f.id);
  const ordersPager = usePagination(orders, f.id);
  const totalKg = orders.filter(o => !isRejectedStatus(o.status)).reduce((n, o) => n + o.kg, 0);
  const totalPaid = orders.reduce((n, o) => n + o.received, 0);
  const totalDue = orders
    .filter((o) => !isRejectedStatus(o.status))
    .reduce((n, o) => n + due(o), 0);

  async function handleEdit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const d: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((value, key) => {
      d[key] = typeof value === 'string' ? value : value.name;
    });
    setBusy(true);
    setError('');
    try {
      await run({ action: 'farmer.edit', id: f.id, data: d });
      setEditOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={f.name}
        backTo="/farmers"
        meta={
          <span className="order-header-number">
            {[f.village, f.district].filter(Boolean).join(', ')}
          </span>
        }
        action={
          <button type="button" onClick={() => setEditOpen(true)}>
            <Pencil size={15} />
            {t('Edit farmer')}
          </button>
        }
      />

      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <div className="detail-grid">
        <div className="detail-col">
          <Card>
            <div className="form-stack">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <Avatar name={f.name} size="lg" />
                <div>
                  <strong style={{ fontSize: 16 }}>{f.village}</strong>
                  {f.district && <small style={{ display: 'block' }}>{f.district}</small>}
                </div>
              </div>
              <div className="kv-grid">
                <div className="kv-item">
                  <span className="kv-label">{t('Mobile')}</span>
                  <span className="kv-val tabular">{f.mobile}</span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">{t('Ordered kg')}</span>
                  <span className="kv-val tabular">{totalKg.toLocaleString('en-IN')} kg</span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">{t('Total paid')}</span>
                  <span className="kv-val tabular">{money(totalPaid)}</span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">{t('Balance due')}</span>
                  <span className="kv-val tabular">{money(totalDue)}</span>
                </div>
                {f.address && (
                  <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                    <span className="kv-label">{t('Address')}</span>
                    <span className="kv-val">{f.address}</span>
                  </div>
                )}
              </div>
              <div className="action-row">
                <a className="btn" href={`tel:${f.mobile}`}>
                  <Phone size={16} />
                  {t('Call farmer')}
                </a>
                <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/91${f.mobile}`}>
                  <MessageSquare size={16} />
                  {t('WhatsApp')}
                </a>
              </div>
            </div>
          </Card>
        </div>

        <div className="detail-col">
          <Card flush>
            <div className="card-head" style={{ padding: '20px 20px 0' }}>
              <h2>{t('Order history')}</h2>
            </div>
            {orders.length ? (
              <>
                {ordersPager.pageItems.map((o) => {
                  const amt = getOrderAmountDisplay(o);
                  return (
                    <Link className="list-row" key={o.id} to={`/order/${o.id}`}>
                      <div className="list-row-main">
                        <span className="list-row-title tabular">
                          {o.number} · {o.kg.toLocaleString('en-IN')} kg
                        </span>
                        <span className="list-row-sub">{formatDateShort(o.date)}</span>
                        <StatusChip order={o} />
                      </div>
                      <div className="list-row-end">
                        {!amt ? (
                          <small>—</small>
                        ) : (
                          <>
                            <strong className="tabular">{amt.primary}</strong>
                            {amt.secondary && <small className="tabular">{amt.secondary}</small>}
                          </>
                        )}
                      </div>
                    </Link>
                  );
                })}
                <Pagination
                  page={ordersPager.page}
                  pageSize={ordersPager.pageSize}
                  total={ordersPager.total}
                  totalPages={ordersPager.totalPages}
                  start={ordersPager.start}
                  end={ordersPager.end}
                  onPageChange={ordersPager.setPage}
                  onPageSizeChange={ordersPager.setPageSize}
                />
              </>
            ) : (
              <p style={{ padding: 20 }}>{t('No orders here yet.')}</p>
            )}
          </Card>
        </div>
      </div>

      <Sheet open={editOpen} title={t('Edit farmer')} onClose={() => setEditOpen(false)}>
        <Form onSubmit={handleEdit} className="form-stack">
          <div className="field">
            <label htmlFor="ef-name">{t('Farmer name')}</label>
            <input id="ef-name" name="name" defaultValue={f.name} required />
          </div>
          <div className="field">
            <label htmlFor="ef-mobile">{t('Mobile number')}</label>
            <input
              id="ef-mobile"
              name="mobile"
              type="tel"
              inputMode="numeric"
              defaultValue={f.mobile}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="ef-village">{t('Village')}</label>
            <input id="ef-village" name="village" defaultValue={f.village} required />
          </div>
          <div className="field">
            <label htmlFor="ef-district">{t('District')}</label>
            <input id="ef-district" name="district" defaultValue={f.district} />
          </div>
          <div className="field">
            <label htmlFor="ef-address">{t('Address')}</label>
            <input id="ef-address" name="address" defaultValue={f.address} />
          </div>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save')}
          </button>
        </Form>
      </Sheet>
    </>
  );
}

export function AddFarmerPage({
  run, s,
}: {
  run: (c: Command, destination?: string) => Promise<string | undefined>;
  s: State;
}) {
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [duplicate, setDuplicate] = useState<Farmer | null>(null);
  useUnsavedGuard(dirty);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const data: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((value, key) => {
      data[key] = typeof value === 'string' ? value : value.name;
    });
    const existing = s.farmers.find((f) => f.mobile === normalizeMobile(data.mobile || ''));
    setDuplicate(existing || null);
    if (existing) { document.getElementById('af-mobile')?.focus(); return; }
    setBusy(true);
    setError('');
    try {
      await run({ action: 'farmer.create', data }, '/farmer/:id');
      setDirty(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('Add farmer')} backTo="/farmers" />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}
      <Form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="form-stack">
        <Card>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="af-name">{t('Farmer name')}</label>
              <input id="af-name" name="name" required />
            </div>
            <div className="field">
              <label htmlFor="af-mobile">{t('Mobile number')}</label>
              <input id="af-mobile" name="mobile" type="tel" inputMode="numeric" required aria-invalid={Boolean(duplicate)} aria-describedby={duplicate ? 'duplicate-mobile' : undefined} onChange={() => setDuplicate(null)} />
              {duplicate && <div id="duplicate-mobile" className="field-error" role="alert">{t('This mobile number is already registered.')} {duplicate.name} <Link to={`/farmer/${duplicate.id}`}>{t('Open that farmer')}</Link></div>}
            </div>
            <div className="field">
              <label htmlFor="af-village">{t('Village')}</label>
              <input id="af-village" name="village" required />
            </div>
            <div className="field">
              <label htmlFor="af-district">{t('District')}</label>
              <input id="af-district" name="district" />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="af-address">{t('Address')}</label>
              <input id="af-address" name="address" />
            </div>
          </div>
        </Card>
        <div className="sticky-footer">
          <Link to="/farmers" className="btn">
            {t('Cancel')}
          </Link>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save farmer')}
          </button>
        </div>
      </Form>
    </>
  );
}
