import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Clock,
  CheckCircle2,
  Truck,
  Wallet,
  Search,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react';
import {
  money,
  due,
  statuses,
  type Command,
  type Order,
  type Role,
  type User,
} from '../../../packages/shared/src/index';
import { api, demo } from './api';
import { setLanguage, t } from './i18n';
import { exportCsv, formatDateShort } from './utils/format';
import { Shell } from './components/Shell';
import { DataTable, type Column } from './components/DataTable';
import {
  Avatar,
  Banner,
  Card,
  EmptyState,
  KpiCard,
  PageHeader,
  ResetFilterButton,
  Sheet,
  Skeleton,
  StatusChip,
} from './components/ui';
import NewOrder from './NewOrder';
import PaymentLog from './PaymentLog';
import Reports from './Reports';
import Team from './Team';
import { EntryPage, GateCheckView, NotFoundPage } from './pages/AuthPages';
import { OrderDetailPage, RecordPaymentPage, ReviewOrderPage } from './pages/OrderDetail';
import { AddFarmerPage, FarmerDetailPage, FarmersListPage } from './pages/FarmerPages';
import {
  ActivityPage,
  InvoicePage,
  PricePage,
  ProfilePage,
  SettingsPage,
} from './pages/AdminPages';

const FOCUSED_PAGES = new Set(['new', 'add-farmer', 'pay', 'review']);

export default function App() {
  const nav = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const requestKeys = useRef(new Map<string, string>());
  const pending = useRef(false);

  const [online, setOnline] = useState(navigator.onLine);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [hindi, setHindi] = useState(localStorage.getItem('language') === 'hi');
  const [theme, setTheme] = useState<'light' | 'dark'>(
    localStorage.getItem('theme') === 'dark' ? 'dark' : 'light',
  );

  const initialRole: Role = location.pathname === '/admin' ? 'Admin' : 'Sales';

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    api
      .me()
      .then(setUser)
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#1B2431' : '#F5F6FA');
    }
  }, [theme]);

  useEffect(() => {
    setLanguage(hindi);
    localStorage.setItem('language', hindi ? 'hi' : 'en');
  }, [hindi]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  const {
    data: s,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['state', user?.id],
    queryFn: () => api.read(),
    enabled: Boolean(user),
    staleTime: 15000,
    retry: false,
  });

  useEffect(() => {
    if (error?.message === 'Session expired') {
      void api.logout();
      qc.clear();
      setUser(null);
      setToast({ tone: 'error', text: 'Session expired. Please sign in again.' });
    }
  }, [error, qc]);

  const parts = location.pathname.split('/').filter(Boolean);
  const page = parts[0] || 'home';
  const id = parts[1];

  async function login(r: Role, mobile?: string, password?: string) {
    setUser(await api.login(r, mobile, password));
    nav('/home');
  }

  async function logout() {
    await api.logout();
    qc.clear();
    setUser(null);
    nav('/');
  }

  async function run(c: Command, destination?: string): Promise<string | undefined> {
    if (!online && !demo) {
      throw Error(t('Offline · Reconnect before saving.'));
    }
    if (pending.current) return undefined;
    pending.current = true;
    const signature = JSON.stringify([c.action, c.id, c.data]);
    const key = requestKeys.current.get(signature) || crypto.randomUUID();
    requestKeys.current.set(signature, key);
    try {
      const result = await api.execute({ ...c, key });
      requestKeys.current.delete(signature);
      await qc.invalidateQueries({ queryKey: ['state'] });
      setToast({ tone: 'ok', text: t('Saved successfully') });
      if (destination) nav(destination.replace(':id', result));
      return result;
    } catch (e) {
      setToast({ tone: 'error', text: (e as Error).message });
      throw e;
    } finally {
      pending.current = false;
    }
  }

  if (!ready) {
    return (
      <div style={{ padding: 24 }}>
        <Skeleton height={240} />
      </div>
    );
  }

  if (!user) {
    return (
      <EntryPage
        page={page}
        hindi={hindi}
        initialRole={initialRole}
        onToggleLanguage={() => setHindi((v) => !v)}
        onLogin={login}
        bannerMessage={toast?.tone === 'error' ? toast.text : undefined}
      />
    );
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  const toggleLanguage = () => setHindi((prev) => !prev);
  const focused = FOCUSED_PAGES.has(page);

  const restrictedCard = (
    <Card>
      <EmptyState
        title={t('Access restricted')}
        action={
          <Link to="/home" className="btn primary">
            {t('Go to dashboard')}
          </Link>
        }
      />
    </Card>
  );

  let body: ReactNode;

  if (isLoading || (!s && !error)) {
    body = (
      <>
        <Skeleton height={44} />
        <div className="kpi-grid">
          <Skeleton height={130} />
          <Skeleton height={130} />
          <Skeleton height={130} />
          <Skeleton height={130} />
        </div>
        <Skeleton height={300} />
      </>
    );
  } else if (!s) {
    body = (
      <Card>
        <EmptyState
          title={(error as Error)?.message || 'Failed to load data'}
          action={
            <button type="button" className="primary" onClick={() => qc.invalidateQueries()}>
              {t('Retry')}
            </button>
          }
        />
      </Card>
    );
  } else if (page === 'home') {
    const query = search.trim().toLowerCase();
    const list = s.orders.filter(
      (o) =>
        (filter === 'All' ||
          (filter === 'Payment due' ? o.status === 'Picked up' && due(o) > 0 : o.status === filter)) &&
        (!query || `${o.farmerName} ${o.number} ${o.token} ${o.vehicle}`.toLowerCase().includes(query)),
    );

    const awaitingCount = s.orders.filter((o) => o.status === 'Requested').length;
    const approvedCount = s.orders.filter((o) => o.status === 'Approved').length;
    const pickedKg = s.orders
      .filter((o) => o.status === 'Picked up')
      .reduce((n, o) => n + (o.loadedKg || 0), 0);
    const outstanding = s.orders
      .filter((o) => o.status === 'Picked up')
      .reduce((n, o) => n + due(o), 0);

    const columns: Column<Order>[] = [
      {
        key: 'farmer',
        header: t('Farmer'),
        render: (o) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name={o.farmerName} size="sm" />
            <div>
              <strong style={{ display: 'block' }}>{o.farmerName}</strong>
              <small className="tabular">
                {o.number}
                {o.token
                  ? ` · ${o.token}`
                  : o.status === 'Requested'
                    ? ` · ${t('Awaiting approval')}`
                    : ''}
              </small>
            </div>
          </div>
        ),
      },
      {
        key: 'qty',
        header: t('Quantity'),
        render: (o) => (
          <div>
            <strong className="tabular">{o.kg.toLocaleString('en-IN')} kg</strong>
            <small style={{ display: 'block' }}>{formatDateShort(o.date)}</small>
          </div>
        ),
      },
      {
        key: 'status',
        header: t('Status'),
        render: (o) => <StatusChip order={o} />,
      },
      {
        key: 'due',
        header: t('Balance due'),
        render: (o) =>
          o.status === 'Rejected' || o.status === 'Cancelled' ? (
            <small>—</small>
          ) : (
            <strong className="tabular">{money(due(o))}</strong>
          ),
      },
      {
        key: 'go',
        header: '',
        width: '44px',
        render: () => <ChevronRight size={16} color="var(--text-muted)" />,
      },
    ];

    body = (
      <>
        <PageHeader
          title={t('Orders')}
          action={
            user.role !== 'Ops' ? (
              <Link to="/new" className="btn primary">
                <Plus size={16} />
                {t('New order')}
              </Link>
            ) : undefined
          }
        />

        <div className="kpi-grid">
          <KpiCard
            label={t('Awaiting approval')}
            value={awaitingCount}
            meta={t('Across visible orders')}
            icon={<Clock size={22} strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('Approved orders')}
            value={approvedCount}
            meta={t('Across visible orders')}
            icon={<CheckCircle2 size={22} strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('Compost picked up')}
            value={`${pickedKg.toLocaleString('en-IN')} kg`}
            meta={t('Across visible orders')}
            icon={<Truck size={22} strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('Outstanding balance')}
            value={money(outstanding)}
            meta={t('Across visible orders')}
            icon={<Wallet size={22} strokeWidth={1.75} />}
          />
        </div>

        <div className="filter-bar">
          <div className="search-box">
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input
              aria-label={t('Search orders')}
              placeholder={t('Search farmer, token, or vehicle')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="filter-trigger"
            aria-pressed={filter !== 'All'}
            onClick={() => setFilterSheetOpen(true)}
          >
            <SlidersHorizontal size={15} />
            {filter === 'All' ? t('Status') : t(filter)}
          </button>
          {(filter !== 'All' || search) && (
            <ResetFilterButton
              onClick={() => {
                setFilter('All');
                setSearch('');
              }}
            />
          )}
        </div>

        <Card flush>
          <DataTable
            rows={list}
            columns={columns}
            resetKey={`${search}-${filter}`}
            onRowClick={(o) => nav(`/order/${o.id}`)}
            emptyTitle={filter !== 'All' || search ? t('No orders match your filters.') : t('No orders here yet.')}
            emptyDescription={
              filter !== 'All' || search ? t('Try clearing your search or status filter.') : undefined
            }
            mobileRow={(o) => (
              <Link className="list-row" key={o.id} to={`/order/${o.id}`}>
                <Avatar name={o.farmerName} size="sm" />
                <div className="list-row-main">
                  <span className="list-row-title">{o.farmerName}</span>
                  <span className="list-row-sub tabular">
                    {o.kg.toLocaleString('en-IN')} kg · {formatDateShort(o.date)}
                  </span>
                  <StatusChip order={o} />
                </div>
                <div className="list-row-end">
                  {o.status === 'Rejected' || o.status === 'Cancelled' ? (
                    <small>—</small>
                  ) : (
                    <>
                      <strong className="tabular">{money(due(o))}</strong>
                      <small>{due(o) > 0 ? t('due') : t('Paid')}</small>
                    </>
                  )}
                </div>
              </Link>
            )}
          />
        </Card>

        <Sheet
          open={filterSheetOpen}
          title={t('Status')}
          onClose={() => setFilterSheetOpen(false)}
          footer={
            <>
              <ResetFilterButton onClick={() => setFilter('All')} />
              <button
                type="button"
                className="primary"
                onClick={() => setFilterSheetOpen(false)}
              >
                {t('Apply')}
              </button>
            </>
          }
        >
          <div className="filter-chips">
            {['All', ...statuses, 'Payment due'].map((st) => (
              <button
                key={st}
                type="button"
                className="filter-pill"
                aria-pressed={filter === st}
                onClick={() => setFilter(st)}
              >
                {t(st)}
              </button>
            ))}
          </div>
        </Sheet>
      </>
    );
  } else if (page === 'farmers') {
    body = <FarmersListPage s={s} user={user} />;
  } else if (page === 'add-farmer') {
    body = user.role === 'Ops' ? restrictedCard : <AddFarmerPage run={run} />;
  } else if (page === 'farmer') {
    const f = s.farmers.find((x) => x.id === id);
    body = f ? (
      <FarmerDetailPage f={f} s={s} run={run} />
    ) : (
      <Card>
        <EmptyState title={t('Farmer not found')} />
      </Card>
    );
  } else if (page === 'new') {
    body = user.role === 'Ops' ? restrictedCard : <NewOrder s={s} run={run} />;
  } else if (page === 'gate') {
    body = user.role === 'Sales' ? restrictedCard : <GateCheckView online={online} />;
  } else if (page === 'order') {
    const o = s.orders.find((x) => x.id === id);
    body = o ? <OrderDetailPage o={o} s={s} user={user} run={run} /> : <NotFoundPage />;
  } else if (page === 'review') {
    const o = s.orders.find((x) => x.id === id);
    body =
      user.role === 'Sales' ? restrictedCard : o ? <ReviewOrderPage o={o} run={run} /> : <NotFoundPage />;
  } else if (page === 'pay') {
    const o = s.orders.find((x) => x.id === id);
    body =
      user.role === 'Sales' ? (
        restrictedCard
      ) : o ? (
        <RecordPaymentPage o={o} run={run} />
      ) : (
        <NotFoundPage />
      );
  } else if (page === 'payments') {
    body = user.role === 'Sales' ? restrictedCard : <PaymentLog s={s} user={user} />;
  } else if (page === 'price') {
    body = user.role === 'Sales' ? restrictedCard : <PricePage s={s} run={run} />;
  } else if (page === 'team') {
    body = user.role !== 'Admin' ? restrictedCard : <Team s={s} run={run} />;
  } else if (page === 'settings') {
    body = user.role !== 'Admin' ? restrictedCard : <SettingsPage s={s} run={run} />;
  } else if (page === 'reports') {
    body = user.role !== 'Admin' ? restrictedCard : <Reports s={s} csv={exportCsv} />;
  } else if (page === 'activity') {
    body = user.role !== 'Admin' ? restrictedCard : <ActivityPage s={s} />;
  } else if (page === 'profile') {
    body = (
      <ProfilePage
        user={user}
        theme={theme}
        hindi={hindi}
        onToggleTheme={toggleTheme}
        onToggleLanguage={toggleLanguage}
        onLogout={logout}
        onResetDemo={
          demo
            ? async () => {
                await api.reset?.();
                await logout();
              }
            : undefined
        }
      />
    );
  } else if (page === 'invoice') {
    const o = s.orders.find((x) => x.id === id);
    body = o?.invoice ? <InvoicePage o={o} s={s} /> : <NotFoundPage />;
  } else {
    body = <NotFoundPage />;
  }

  return (
    <Shell
      user={user}
      theme={theme}
      hindi={hindi}
      globalSearch={search}
      focused={focused}
      onToggleTheme={toggleTheme}
      onToggleLanguage={toggleLanguage}
      onGlobalSearch={(v) => {
        setSearch(v);
        if (page !== 'home') nav('/home');
      }}
      onLogout={logout}
    >
      {!online && (
        <Banner tone="warn">
          {demo
            ? t('Offline · Demo data is saved on this device.')
            : t('Offline · Reconnect before saving.')}
        </Banner>
      )}
      {toast && (
        <Banner tone={toast.tone} onDismiss={() => setToast(null)}>
          {toast.text}
        </Banner>
      )}
      {body}
    </Shell>
  );
}
