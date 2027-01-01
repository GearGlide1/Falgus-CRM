import { Form } from './components/Form';
import {
  autoPassword,
  humanizeError,
  normalizeMobile,
} from '../../../packages/shared/src/index';
import { useState, type FormEvent } from 'react';
import {
  UserPlus,
  KeyRound,
  Share2,
  Copy,
  Check,
  ShieldOff,
  ShieldCheck,
  Info,
} from 'lucide-react';
import type { State, Command, Role, User } from '../../../packages/shared/src/index';
import { t } from './i18n';
import { Avatar, Banner, Card, ConfirmSheet, PageHeader, Sheet } from './components/ui';
import { Pagination, usePagination } from './components/Pagination';

export default function Team({
  s,
  run,
}: {
  s: State;
  run: (c: Command) => Promise<string | undefined>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createMobile, setCreateMobile] = useState('');
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [toggleTarget, setToggleTarget] = useState<User | null>(null);
  const [credentials, setCredentials] = useState<{ mobile: string; password: string; role?: Role } | null>(null);

  const activeAdmins = s.users.filter((x) => x.active && x.role === 'Admin').length;
  const teamPager = usePagination(s.users, '');
  const normalizedCreateMobile = normalizeMobile(createMobile);
  const validPreviewMobile = /^\d{10}$/.test(normalizedCreateMobile);

  async function confirmToggle() {
    if (!toggleTarget) return;
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.toggle', id: toggleTarget.id, data: {} });
      setToggleTarget(null);
    } catch (e) {
      setError(humanizeError(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!resetTarget) return;
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.reset', id: resetTarget.id, data: {} });
      setCredentials({
        mobile: resetTarget.mobile,
        password: autoPassword(resetTarget.mobile),
        role: resetTarget.role,
      });
      setResetTarget(null);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const mobile = normalizeMobile(String(fd.get('mobile') || ''));
    const data = {
      name: String(fd.get('name') || '').trim(),
      mobile,
      role: String(fd.get('role') || 'Sales') as Role,
    };
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.create', data });
      setCredentials({ mobile: data.mobile, password: autoPassword(data.mobile), role: data.role });
      setCreateMobile('');
      setCreateOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    if (!credentials) return;
    const text = `Falgus CRM\n${credentials.role ? `Role: ${credentials.role}\n` : ''}Mobile: ${credentials.mobile}\nPassword: ${credentials.password}`;
    setError('');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Falgus login', text });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        el.remove();
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(humanizeError(err));
      }
    }
  }

  return (
    <>
      <PageHeader
        title={t('Team logins')}
        action={
          <button
            type="button"
            className="primary"
            onClick={() => {
              setError('');
              setCreateMobile('');
              setCreateOpen(true);
            }}
          >
            <UserPlus size={16} />
            {t('Create login')}
          </button>
        }
      />

      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <Card flush>
        {teamPager.pageItems.map((u) => {
          const isLastAdmin = u.active && u.role === 'Admin' && activeAdmins === 1;
          return (
            <div className="list-row team-row" key={u.id}>
              <div className="team-row-info">
                <Avatar name={u.name} size="sm" />
                <div className="list-row-main">
                  <span className="list-row-title">{u.name}</span>
                  <span className="list-row-sub tabular">
                    {t(u.role)} · {u.mobile}
                  </span>
                </div>
                <span className={`chip ${u.active ? 'chip-picked-up' : 'chip-cancelled'}`}>
                  {u.active ? t('Active') : t('Disabled')}
                </span>
              </div>
              <div className="team-row-actions">
                <button
                  type="button"
                  className="btn-sm"
                  disabled={isLastAdmin}
                  onClick={() => setToggleTarget(u)}
                >
                  {u.active ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                  {u.active ? t('Disable') : t('Enable')}
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => setResetTarget(u)}
                >
                  <KeyRound size={15} />
                  {t('Reset password')}
                </button>
              </div>
            </div>
          );
        })}
        <Pagination
          page={teamPager.page}
          pageSize={teamPager.pageSize}
          total={teamPager.total}
          totalPages={teamPager.totalPages}
          start={teamPager.start}
          end={teamPager.end}
          onPageChange={teamPager.setPage}
          onPageSizeChange={teamPager.setPageSize}
        />
      </Card>

      <Sheet
        open={createOpen}
        title={t('Create login')}
        onClose={() => setCreateOpen(false)}
      >
        <Form onSubmit={handleCreate} className="form-stack">
          {error && <Banner tone="error">{error}</Banner>}
          <div className="field">
            <label htmlFor="team-name">{t('Name')}</label>
            <input id="team-name" name="name" type="text" minLength={2} required placeholder="Full name" />
          </div>
          <div className="field">
            <label htmlFor="team-mobile">{t('Mobile')}</label>
            <input
              id="team-mobile"
              name="mobile"
              type="tel"
              inputMode="numeric"
              value={createMobile}
              onChange={(e) => setCreateMobile(e.target.value)}
              placeholder="10-digit mobile number"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="team-role">{t('Role')}</label>
            <select id="team-role" name="role" defaultValue="Sales">
              <option value="Sales">{t('Sales')}</option>
              <option value="Ops">{t('Ops')}</option>
              <option value="Admin">{t('Admin')}</option>
            </select>
          </div>
          <div className="auto-pw-note" role="note">
            <Info size={16} aria-hidden="true" />
            <span>
              {t('Password is set automatically')}:{' '}
              <strong className="mono-val">
                {validPreviewMobile ? autoPassword(normalizedCreateMobile) : '<mobile>@falgus'}
              </strong>
            </span>
          </div>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Create login')}
          </button>
        </Form>
      </Sheet>

      <ConfirmSheet
        open={Boolean(resetTarget)}
        title={t('Reset password')}
        description={
          resetTarget
            ? `${resetTarget.name} (${resetTarget.mobile}) — ${t('Reset password to default and end active sessions?')}`
            : ''
        }
        confirmLabel={t('Confirm reset')}
        busy={busy}
        onConfirm={handleReset}
        onClose={() => setResetTarget(null)}
      />

      <ConfirmSheet
        open={Boolean(toggleTarget)}
        title={toggleTarget?.active ? t('Disable') : t('Enable')}
        description={t('Change this login’s access?')}
        confirmLabel={toggleTarget?.active ? t('Disable') : t('Enable')}
        danger={Boolean(toggleTarget?.active)}
        busy={busy}
        onConfirm={confirmToggle}
        onClose={() => setToggleTarget(null)}
      />

      <Sheet
        open={Boolean(credentials)}
        title={t('Login credentials')}
        onClose={() => setCredentials(null)}
        footer={
          <>
            <button type="button" onClick={() => setCredentials(null)}>
              {t('Dismiss')}
            </button>
            <button type="button" className="primary" onClick={handleShare}>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Share2 size={16} />
              ) : copied ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}
              {copied ? t('Copied') : t('Share credentials')}
            </button>
          </>
        }
      >
        {credentials && (
          <div className="form-stack">
            <div className="kv-grid">
              {credentials.role && (
                <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                  <span className="kv-label">{t('Role')}</span>
                  <span className="kv-val">{t(credentials.role)}</span>
                </div>
              )}
              <div className="kv-item">
                <span className="kv-label">{t('Mobile')}</span>
                <span className="kv-val tabular">{credentials.mobile}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">{t('Password')}</span>
                <span className="kv-val mono-val">{credentials.password}</span>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
