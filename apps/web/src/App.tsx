import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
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
  ArrowRight,
} from 'lucide-react';
import {
  money,
  selectKpis,
  humanizeError,
  due,
  isRejectedStatus,
  statuses,
  type Command,
  type Order,
  type Role,
  type User,
  type State,
} from '../../../packages/shared/src/index';
import { api } from './api';
import { setLanguage, t, useLanguage } from './i18n';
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
  SegmentedControl,
  Sheet,
  Skeleton,
  StatusChip,
  getOrderAmountDisplay,
} from './components/ui';
import NewOrder from './NewOrder';
import { AuthLoadingScreen, EntryPage, GateCheckView, NotFoundPage } from './pages/AuthPages';
import { OrderDetailPage, RecordPaymentPage, ReviewOrderPage } from './pages/OrderDetail';
import { AddFarmerPage, FarmerDetailPage, FarmersListPage } from './pages/FarmerPages';

import { NavigationGuard, confirmLeave } from './hooks/useUnsavedGuard';
import { useDebouncedValue } from './hooks/useDebouncedValue';

const FOCUSED_PAGES = new Set(['new', 'add-farmer', 'pay', 'review']);
const PaymentLog = lazy(() => import('./PaymentLog'));
const Reports = lazy(() => import('./Reports'));
const Team = lazy(() => import('./Team'));
const SalesInvoices = lazy(() => import('./pages/SalesInvoices'));
const PublicInvoicePage = lazy(() => import('./pages/PublicInvoicePage'));
const ActivityPage = lazy(() => import('./pages/AdminPages').then((module) => ({ default: module.ActivityPage })));
const InvoicePage = lazy(() => import('./pages/AdminPages').then((module) => ({ default: module.InvoicePage })));
const PricePage = lazy(() => import('./pages/AdminPages').then((module) => ({ default: module.PricePage })));
const ProfilePage = lazy(() => import('./pages/AdminPages').then((module) => ({ default: module.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/AdminPages').then((module) => ({ default: module.SettingsPage })));

export default function App() {
  const nav = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const requestKeys = useRef(new Map<string, string>());
  const pending = useRef(false);

  const [online, setOnline] = useState(navigator.onLine);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(() => location.pathname.split('/').filter(Boolean)[0] === 'i');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [filter, setFilter] = useState('All');
  const [rep, setRep] = useState('All');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const lang = useLanguage();
  const hindi = lang === 'hi';
  const [theme, setTheme] = useState<'light' | 'dark'>(
    localStorage.getItem('theme') === 'dark' ? 'dark' : 'light',
  );

  const parts = location.pathname.split('/').filter(Boolean);
  const page = parts[0] || 'home';
  const id = parts[1];

  const isPublicInvoiceRoute = page === 'i';
  const isAuthRoute =
    location.pathname === '/' ||
    page === 'login' ||
    page === 'admin' ||
    page === 'staff';
  const isPublicRoute = isAuthRoute || page === 'gate' || isPublicInvoiceRoute;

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
    if (isPublicInvoiceRoute) return;
    api
      .me()
      .then(setUser)
      .catch((e) => setToast({ tone: 'error', text: humanizeError(e) }))
      .finally(() => setReady(true));
  }, [isPublicInvoiceRoute]);

  // Redirect unauthenticated users away from protected routes, and authenticated users away from auth routes
  useEffect(() => {
    if (!ready) return;
    if (!user && !isPublicRoute) {
      nav('/', { replace: true });
    } else if (user && isAuthRoute) {
      nav('/home', { replace: true });
    }
  }, [ready, user, isPublicRoute, isAuthRoute, nav]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const entryScreen = ready && !user && !isPublicInvoiceRoute;
      meta.setAttribute(
        'content',
        entryScreen ? '#3262D7' : theme === 'dark' ? '#1B2431' : '#F5F6FA',
      );
    }
  }, [theme, ready, user, isPublicInvoiceRoute]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const {
    data: s,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['state', user?.id],
    queryFn: ({ signal }) => api.read(signal),
    enabled: Boolean(user) && !isPublicInvoiceRoute,
    staleTime: 15000,
    retry: false,
  });

  useEffect(() => {
    if (error?.message !== 'Session expired') return;
    const timer = window.setTimeout(() => {
      void api.logout().catch(() => { });
      qc.clear();
      setUser(null);
      setToast({ tone: 'error', text: 'Session expired. Please sign in again.' });
      nav('/', { replace: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [error, qc, nav]);

  async function login(r: Role, mobile: string, password: string) {
    const authenticated = await api.login(r, mobile, password);
    setUser(authenticated);
    nav('/home', { replace: true });
  }

  async function logout() {
    if (!confirmLeave()) return;
    try {
      await api.logout();
    } catch (e) {
      setToast({ tone: 'error', text: humanizeError(e) });
    } finally {
      window.dispatchEvent(new Event('crm:saved'));
      await qc.cancelQueries();
      qc.clear();
      requestKeys.current.clear();
      setUser(null);
      nav('/', { replace: true });
    }
  }

  async function run(c: Command, destination?: string): Promise<string | undefined> {
    if (!online) {
      throw Error(t('Offline · Reconnect before saving.'));
    }
    if (pending.current) throw Error(t('A save is already in progress.'));
    pending.current = true;
    const signature = JSON.stringify([c.action, c.id, c.data]);
    const key = requestKeys.current.get(signature) || crypto.randomUUID();
    requestKeys.current.set(signature, key);
    const stateKey = ['state', user?.id];
    let previous: State | undefined;
    try {
      // Only farmer edits update optimistically; money, approval, rejection, pickup, price, and record-open wait for server.
      if (c.id && c.action === 'farmer.edit') {
        await qc.cancelQueries({ queryKey: stateKey });
        previous = qc.getQueryData<State>(stateKey);
        if (previous) {
          const next: State = { ...previous };
          next.farmers = previous.farmers.map((farmer) =>
            farmer.id === c.id
              ? {
                  ...farmer,
                  ...Object.fromEntries(
                    ['name', 'mobile', 'village', 'address', 'district']
                      .filter((field) => typeof c.data[field] === 'string')
                      .map((field) => [field, c.data[field]]),
                  ),
                }
              : farmer,
          );
          qc.setQueryData(stateKey, next);
        }
      }
      const result = await api.execute({ ...c, key });
      requestKeys.current.delete(signature);
      await qc.invalidateQueries({ queryKey: ['state'] });
      window.dispatchEvent(new Event('crm:saved'));
      setToast({ tone: 'ok', text: t('Saved successfully') });
      if (destination) nav(destination.replace(':id', result));
      return result;
    } catch (e) {
      if (previous) qc.setQueryData(stateKey, previous);
      throw new Error(humanizeError(e));
    } finally {
      pending.current = false;
    }
  }

  // Public, unauthenticated invoice view (never redirects to login)
  if (isPublicInvoiceRoute) {
    return (
      <Suspense
        fallback={
          <div className="public-invoice-shell">
            <main className="public-invoice-main" role="status" aria-label={t('Loading')}>
              <Skeleton height={80} />
              <Skeleton height={380} />
            </main>
          </div>
        }
      >
        <PublicInvoicePage token={id || ''} />
      </Suspense>
    );
  }

  if (!ready) {
    return <AuthLoadingScreen />;
  }

  if (!user) {
    const entryView: 'welcome' | 'admin-login' | 'staff-login' | 'gate' =
      page === 'gate'
        ? 'gate'
        : page === 'admin' || (page === 'login' && id === 'admin')
          ? 'admin-login'
          : page === 'staff' || page === 'login'
            ? 'staff-login'
            : 'welcome';

    return (
      <EntryPage
        view={entryView}
        initialToken={entryView === 'gate' ? id : undefined}
        online={online}
        hindi={hindi}
        onToggleLanguage={() => setLanguage(!hindi)}
        onLogin={login}
        bannerMessage={toast?.tone === 'error' ? toast.text : undefined}
      />
    );
  }

  if (user && isAuthRoute) {
    return <AuthLoadingScreen />;
  }

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  const toggleLanguage = () => setLanguage(!hindi);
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
      <div role="status" aria-label={t('Loading')} aria-busy="true">
        <Skeleton height={44} />
        {page === 'home' && (
          <div className="kpi-grid">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} height={130} />
            ))}
          </div>
        )}
        {(page === 'farmer' || page === 'order') && (
          <div className="kpi-grid">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} height={100} />
            ))}
          </div>
        )}
        {(page === 'home' || page === 'farmers') && <Skeleton height={48} />}
        <Skeleton height={page === 'home' || page === 'farmers' ? 360 : 300} />
      </div>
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
    const isInvoicesTab = id === 'invoices';
    if (isInvoicesTab && user.role !== 'Admin') {
      body = restrictedCard;
    } else if (isInvoicesTab && user.role === 'Admin') {
      body = (
        <>
          <PageHeader
            title={t('Sales Invoices')}
            meta={
              <span>
                {t('All issued invoices')} · {user.name}
              </span>
            }
          />
          <div className="home-module-switch">
            <SegmentedControl
              label={t('Dashboard view')}
              value="invoices"
              onChange={(next) => nav(next === 'invoices' ? '/home/invoices' : '/home')}
              options={[
                { value: 'orders', label: t('Orders') },
                { value: 'invoices', label: t('Sales Invoices') },
              ]}
            />
          </div>
          <SalesInvoices s={s} />
        </>
      );
    } else {
      const userNames = new Map(s.users.map((person) => [person.id, person.name]));
      const query = debouncedSearch.trim().toLowerCase();
      const filterOptions =
        user.role === 'Ops'
          ? ['All', 'Requested', 'Approved']
          : user.role === 'Admin'
            ? ['All', ...statuses, 'Payment due', 'Archived']
            : ['All', ...statuses, 'Payment due'];
      const effectiveFilter = filterOptions.includes(filter) ? filter : 'All';

      const list = s.orders.filter(
        (o) =>
          (rep === 'All' || o.by === rep) &&
          (effectiveFilter === 'All' ||
            (effectiveFilter === 'Payment due'
              ? o.status === 'Picked up' && due(o) > 0
              : effectiveFilter === 'Archived'
                ? o.status === 'Picked up' || isRejectedStatus(o.status)
                : effectiveFilter === 'Rejected'
                  ? isRejectedStatus(o.status)
                  : o.status === effectiveFilter)) &&
          (!query ||
            `${o.farmerName} ${o.number} ${o.token} ${o.vehicle}`.toLowerCase().includes(query)),
      );

      const {
        awaitingApproval: awaitingCount,
        approvedCount,
        pickedUpKg: pickedKg,
        dueAmount: outstanding,
        dueOrderCount,
      } = selectKpis(list);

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
        { key: 'rep', header: t('Sales rep'), render: (o) => userNames.get(o.by) || user.name },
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
          key: 'amount',
          header: t('Amount'),
          render: (o) => {
            const amt = getOrderAmountDisplay(o);
            if (!amt) return <small>—</small>;
            return (
              <div className="amount-cell">
                <strong className="tabular">{amt.primary}</strong>
                {amt.secondary && <small className="tabular">{amt.secondary}</small>}
              </div>
            );
          },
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
            meta={
              <span>
                {t(user.role === 'Sales' ? 'My book' : 'All orders')} · {user.name} ·{' '}
                {t('Order numbers are unique identifiers.')}
              </span>
            }
            action={
              user.role !== 'Ops' ? (
                <Link to="/new" className="btn primary">
                  <Plus size={16} />
                  {t('New order')}
                </Link>
              ) : undefined
            }
          />

          {user.role === 'Admin' && (
            <div className="home-module-switch">
              <SegmentedControl
                label={t('Dashboard view')}
                value="orders"
                onChange={(next) => nav(next === 'invoices' ? '/home/invoices' : '/home')}
                options={[
                  { value: 'orders', label: t('Orders') },
                  { value: 'invoices', label: t('Sales Invoices') },
                ]}
              />
            </div>
          )}

          {user.role === 'Ops' &&
            (awaitingCount > 0 ? (
              <button
                type="button"
                className="ops-hero-banner"
                onClick={() => {
                  setFilter('Requested');
                  setSearch('');
                  document
                    .getElementById('orders-list')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <div className="ops-hero-icon" aria-hidden="true">
                  <Clock size={24} strokeWidth={1.75} />
                </div>
                <div className="ops-hero-copy">
                  <span className="ops-hero-count tabular">{awaitingCount}</span>
                  <span className="ops-hero-title">
                    {awaitingCount === 1
                      ? t('order awaiting approval')
                      : t('orders awaiting approval')}
                  </span>
                  <span className="ops-hero-sub">{t('Review pending orders')}</span>
                </div>
                <span className="ops-hero-cta" aria-hidden="true">
                  <ArrowRight size={20} strokeWidth={2} />
                </span>
              </button>
            ) : (
              <div className="ops-hero-banner ops-hero-caught-up" role="status">
                <div className="ops-hero-icon" aria-hidden="true">
                  <CheckCircle2 size={24} strokeWidth={1.75} />
                </div>
                <div className="ops-hero-copy">
                  <span className="ops-hero-title">{t('All caught up')}</span>
                  <span className="ops-hero-sub">{t('No orders waiting for approval.')}</span>
                </div>
              </div>
            ))}

          <p className="scope-note">
            {t(
              effectiveFilter !== 'All' || search || rep !== 'All'
                ? 'Totals for filtered orders'
                : 'Totals for all orders in this book',
            )}
          </p>
          <div className="kpi-grid">
            <KpiCard
              label={t('Awaiting approval')}
              meta={t('Requested orders')}
              value={awaitingCount}
              icon={<Clock size={22} strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('Approved orders')}
              meta={t('Approved, awaiting collection')}
              value={approvedCount}
              icon={<CheckCircle2 size={22} strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('Compost picked up')}
              meta={t('Actual loaded weight on collected orders')}
              value={`${pickedKg.toLocaleString('en-IN')} kg`}
              icon={<Truck size={22} strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('Outstanding balance')}
              meta={`${dueOrderCount} ${t('orders · approved and collected')}`}
              value={money(outstanding)}
              icon={<Wallet size={22} strokeWidth={1.75} />}
            />
          </div>

          {user.role !== 'Sales' && (
            <div className="field">
              <label htmlFor="orders-rep">{t('Sales rep')}</label>
              <select id="orders-rep" value={rep} onChange={(e) => setRep(e.target.value)}>
                <option value="All">{t('All orders')}</option>
                {s.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.id === user.id ? `${t('My book')} · ` : ''}
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <small>
            {t(
              'Status shows fulfillment first, then payment. Payment due filters collected orders with an unpaid balance.',
            )}
          </small>
          <div id="orders-list" className="filter-bar">
            <div className="search-box">
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
              <input
                aria-label={t('Search by farmer, order number, token, or vehicle')}
                placeholder={t('Search orders')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="filter-trigger"
              aria-pressed={effectiveFilter !== 'All'}
              onClick={() => setFilterSheetOpen(true)}
            >
              <SlidersHorizontal size={15} />
              {effectiveFilter === 'All' ? t('Status') : t(effectiveFilter)}
            </button>
            {(effectiveFilter !== 'All' || search) && (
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
              resetKey={`${search}-${effectiveFilter}-${rep}`}
              onRowClick={(o) => nav(`/order/${o.id}`)}
              emptyTitle={
                effectiveFilter !== 'All' || search
                  ? t('No orders match your filters.')
                  : t('No orders here yet.')
              }
              emptyDescription={
                effectiveFilter !== 'All' || search
                  ? t('Try clearing your search or status filter.')
                  : undefined
              }
              mobileRow={(o) => {
                const amt = getOrderAmountDisplay(o);
                return (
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
              }}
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
              {filterOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  className="filter-pill"
                  aria-pressed={effectiveFilter === st}
                  onClick={() => setFilter(st)}
                >
                  {t(st)}
                </button>
              ))}
            </div>
          </Sheet>
        </>
      );
    }
  } else if (page === 'farmers') {
    body = user.role === 'Ops' ? restrictedCard : <FarmersListPage s={s} user={user} />;
  } else if (page === 'add-farmer') {
    body = user.role === 'Ops' ? restrictedCard : <AddFarmerPage run={run} s={s} />;
  } else if (page === 'farmer') {
    if (user.role === 'Ops') {
      body = restrictedCard;
    } else {
      const f = s.farmers.find((x) => x.id === id);
      body = f ? (
        <FarmerDetailPage f={f} s={s} run={run} />
      ) : (
        <Card>
          <EmptyState title={t('Farmer not found')} />
        </Card>
      );
    }
  } else if (page === 'new') {
    body = user.role === 'Ops' ? restrictedCard : <NewOrder s={s} run={run} userId={user.id} />;
  } else if (page === 'gate') {
    body = user.role === 'Sales' ? restrictedCard : <GateCheckView online={online} initialToken={id} />;
  } else if (page === 'order') {
    const o = s.orders.find((x) => x.id === id);
    body = o ? (
      <OrderDetailPage key={o.id} o={o} s={s} user={user} run={run} />
    ) : (
      <Card>
        <EmptyState
          title={t('Order unavailable in your book')}
          description={t('Ask Ops or Admin to check the order owner.')}
        />
      </Card>
    );
  } else if (page === 'review') {
    const o = s.orders.find((x) => x.id === id);
    body =
      user.role === 'Sales' ? (
        restrictedCard
      ) : o ? (
        <ReviewOrderPage
          key={o.id}
          o={o}
          user={user}
          settings={s.settings}
          run={run}
          activityDates={new Set(s.orders.map((x) => x.date))}
        />
      ) : (
        <NotFoundPage />
      );
  } else if (page === 'pay') {
    const o = s.orders.find((x) => x.id === id);
    body =
      user.role === 'Sales' ? (
        restrictedCard
      ) : o ? (
        <RecordPaymentPage key={o.id} o={o} run={run} />
      ) : (
        <NotFoundPage />
      );
  } else if (page === 'payments') {
    body = user.role !== 'Admin' ? restrictedCard : <PaymentLog s={s} user={user} />;
  } else if (page === 'price') {
    body = user.role !== 'Admin' ? restrictedCard : <PricePage s={s} run={run} />;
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
      <NavigationGuard />
      {!online && (
        <Banner tone="warn">
          {t('Offline · Reconnect before saving.')}
        </Banner>
      )}
      {toast && (
        <Banner tone={toast.tone} onDismiss={() => setToast(null)}>
          {toast.text}
        </Banner>
      )}
      <Suspense
        fallback={
          <div role="status" aria-label={t('Loading')}>
            <Skeleton height={44} />
            <Skeleton height={300} />
          </div>
        }
      >
        {body}
      </Suspense>
    </Shell>
  );
}
