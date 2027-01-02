import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Wallet,
  ScanLine,
  Tag,
  BarChart3,
  UserCog,
  Settings,
  Activity,
  User as UserIcon,
  Menu,
  Search,
  LogOut,
  Sun,
  Moon,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Languages,
} from 'lucide-react';
import type { User } from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import { Avatar, Sheet } from './ui';

interface NavItem {
  path: string;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'primary' | 'admin' | 'account';
}

export function buildNavItems(user: User): NavItem[] {
  const items: NavItem[] = [
    { path: 'home', label: 'Home', icon: LayoutDashboard, group: 'primary' },
  ];
  if (user.role !== 'Ops') {
    items.push({ path: 'farmers', label: 'Farmers', icon: Users, group: 'primary' });
  }
  if (user.role !== 'Sales') {
    items.push({ path: 'gate', label: 'Gate', icon: ScanLine, group: 'primary' });
  }
  if (user.role === 'Admin') {
    items.push(
      { path: 'payments', label: 'Payments', icon: Wallet, group: 'primary' },
      { path: 'price', label: 'Price', icon: Tag, group: 'primary' },
      { path: 'reports', label: 'Reports', icon: BarChart3, group: 'admin' },
      { path: 'team', label: 'Team', icon: UserCog, group: 'admin' },
      { path: 'settings', label: 'Settings', icon: Settings, group: 'admin' },
      { path: 'activity', label: 'Activity', icon: Activity, group: 'admin' },
    );
  }
  items.push({ path: 'profile', label: 'Profile', icon: UserIcon, group: 'account' });
  return items;
}

export function Shell({
  user,
  theme,
  hindi,
  globalSearch,
  focused = false,
  onToggleTheme,
  onToggleLanguage,
  onGlobalSearch,
  onLogout,
  children,
}: {
  user: User;
  theme: 'light' | 'dark';
  hindi: boolean;
  globalSearch: string;
  focused?: boolean;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onGlobalSearch: (v: string) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const location = useLocation();
  const page = location.pathname.split('/').filter(Boolean)[0] || 'home';
  const [expanded, setExpanded] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('sidebar-expanded');
    return saved ? saved === '1' : window.innerWidth >= 1280;
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  const accountRef = useRef<HTMLDivElement>(null);

  if (prevPathname !== location.pathname) {
    setPrevPathname(location.pathname);
    if (moreOpen) setMoreOpen(false);
    if (accountOpen) setAccountOpen(false);
  }

  useEffect(() => {
    localStorage.setItem('sidebar-expanded', expanded ? '1' : '0');
  }, [expanded]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1280 && window.innerWidth >= 1024) {
        setExpanded(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const navItems = buildNavItems(user);
  const primaryItems = navItems.filter((i) => i.group === 'primary');
  const adminItems = navItems.filter((i) => i.group === 'admin');
  const accountItems = navItems.filter((i) => i.group === 'account');

  const mobileTabs =
    user.role === 'Sales'
      ? [
          { path: 'home', label: 'Home', icon: LayoutDashboard },
          { path: 'farmers', label: 'Farmers', icon: Users },
          { path: 'new', label: 'New', icon: Plus },
          { path: 'profile', label: 'Profile', icon: UserIcon },
        ]
      : user.role === 'Ops'
        ? [
            { path: 'home', label: 'Home', icon: LayoutDashboard },
            { path: 'gate', label: 'Gate', icon: ScanLine },
            { path: 'profile', label: 'Profile', icon: UserIcon },
          ]
        : [
            { path: 'home', label: 'Home', icon: LayoutDashboard },
            { path: 'gate', label: 'Gate', icon: ScanLine },
            { path: 'payments', label: 'Payments', icon: Wallet },
            { path: 'farmers', label: 'Farmers', icon: Users },
          ];

  const mobileTabPaths = new Set(mobileTabs.map((tab) => tab.path));
  const moreActive = moreOpen || (user.role === 'Admin' && !mobileTabPaths.has(page));

  return (
    <div className={`app ${expanded ? 'expanded' : ''}`}>
      <aside className="sidebar" aria-label={t('Workspace navigation')}>
        <Link className="sidebar-brand" to="/home" title="Falgu’s CRM">
          <img src="/logo.png" alt="Falgu’s" />
          <span className="sidebar-wordmark">
            <span className="accent-part">Falgu’s</span> CRM
          </span>
        </Link>

        <nav className="sidebar-nav">
          <span className="sidebar-group-label">{t('Workspace')}</span>
          {primaryItems.map((item) => (
            <Link
              key={item.path}
              to={`/${item.path}`}
              title={t(item.label)}
              aria-label={t(item.label)}
              className={`sidebar-link ${page === item.path ? 'active' : ''}`}
            >
              <item.icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className="sidebar-link-label">{t(item.label)}</span>
            </Link>
          ))}

          {adminItems.length > 0 && (
            <>
              <div className="sidebar-divider" />
              <span className="sidebar-group-label">{t('Admin')}</span>
              {adminItems.map((item) => (
                <Link
                  key={item.path}
                  to={`/${item.path}`}
                  title={t(item.label)}
                  aria-label={t(item.label)}
                  className={`sidebar-link ${page === item.path ? 'active' : ''}`}
                >
                  <item.icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className="sidebar-link-label">{t(item.label)}</span>
                </Link>
              ))}
            </>
          )}

          <div className="sidebar-divider" />
          {accountItems.map((item) => (
            <Link
              key={item.path}
              to={`/${item.path}`}
              title={t(item.label)}
              aria-label={t(item.label)}
              className={`sidebar-link ${page === item.path ? 'active' : ''}`}
            >
              <item.icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className="sidebar-link-label">{t(item.label)}</span>
            </Link>
          ))}
        </nav>

        <button
          type="button"
          className="sidebar-link"
          style={{ border: 0, background: 'transparent', width: '100%' }}
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? t('Collapse') : t('Expand')}
          title={expanded ? t('Collapse') : t('Expand')}
        >
          {expanded ? <PanelLeftClose size={20} strokeWidth={1.75} /> : <PanelLeftOpen size={20} strokeWidth={1.75} />}
          <span className="sidebar-link-label">{expanded ? t('Collapse') : t('Expand')}</span>
        </button>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <Link to="/home" className="topbar-brand-mobile">
              <img src="/logo.png" alt="Falgu’s" />
              <span>Falgu’s</span>
            </Link>
            <div className="topbar-search">
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
              <input
                type="search"
                aria-label={t('Search by farmer, order number, token, or vehicle')}
                placeholder={t('Search orders')}
                value={globalSearch}
                onChange={(e) => onGlobalSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={onToggleLanguage}
              aria-label={hindi ? 'Switch to English' : 'हिन्दी में बदलें'}
            >
              <Languages size={16} strokeWidth={1.75} />
              <span>{hindi ? 'EN' : 'हिं'}</span>
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? t('Dark theme') : t('Light theme')}
            >
              {theme === 'light' ? <Moon size={18} strokeWidth={1.75} /> : <Sun size={18} strokeWidth={1.75} />}
            </button>

            <div className="popover-anchor" ref={accountRef}>
              <button
                type="button"
                className="account-trigger"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
              >
                <Avatar name={user.name} size="sm" />
                <span className="account-meta">
                  <span className="account-name">{user.name}</span>
                  <span className="account-role">{t(user.role)}</span>
                </span>
                <ChevronDown size={16} strokeWidth={1.75} />
              </button>
              {accountOpen && (
                <div className="popover-menu" role="menu">
                  <Link to="/profile" role="menuitem">
                    <UserIcon size={16} strokeWidth={1.75} />
                    {t('Profile')}
                  </Link>
                  {user.role === 'Admin' && (
                    <Link to="/settings" role="menuitem">
                      <Settings size={16} strokeWidth={1.75} />
                      {t('Settings')}
                    </Link>
                  )}
                  <button type="button" role="menuitem" onClick={onLogout}>
                    <LogOut size={16} strokeWidth={1.75} />
                    {t('Log out')}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn-icon mobile-logout-btn"
              aria-label={t('Log out')}
              onClick={onLogout}
            >
              <LogOut size={18} strokeWidth={1.75} />
            </button>
          </div>
        </header>

        <main className={`main ${focused ? 'main-focused' : ''}`}>{children}</main>

        {!focused && (
          <nav className="bottom-nav" aria-label={t('Mobile navigation')}>
            {mobileTabs.map((tab) => (
              <Link
                key={tab.path}
                to={`/${tab.path}`}
                className={page === tab.path ? 'active' : ''}
              >
                <tab.icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{t(tab.label)}</span>
              </Link>
            ))}
            {user.role === 'Admin' && (
              <button
                type="button"
                className={moreActive ? 'active' : ''}
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
              >
                <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('More')}</span>
              </button>
            )}
          </nav>
        )}

        <Sheet open={moreOpen} title={t('More')} onClose={() => setMoreOpen(false)}>
          <div className="more-grid">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={`/${item.path}`}
                className={`more-link ${page === item.path ? 'active' : ''}`}
                onClick={() => setMoreOpen(false)}
              >
                <item.icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{t(item.label)}</span>
              </Link>
            ))}
          </div>
        </Sheet>
      </div>
    </div>
  );
}
