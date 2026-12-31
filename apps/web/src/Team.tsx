import { useState, type FormEvent } from 'react';
import {
  UserPlus,
  KeyRound,
  Share2,
  Copy,
  Check,
  ShieldOff,
  ShieldCheck,
} from 'lucide-react';
import type { State, Command, Role, User } from '../../../packages/shared/src/index';
import { demo } from './api';
import { t } from './i18n';
import { Avatar, Banner, Card, ConfirmSheet, PageHeader, Sheet } from './components/ui';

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
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [toggleTarget, setToggleTarget] = useState<User | null>(null);
  const [credentials, setCredentials] = useState<{ mobile: string; password: string } | null>(null);

  const activeAdmins = s.users.filter((x) => x.active && x.role === 'Admin').length;

  async function confirmToggle() {
    if (!toggleTarget) return;
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.toggle', id: toggleTarget.id, data: {} });
      setToggleTarget(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    const password = String(new FormData(e.currentTarget).get('password') || '');
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.reset', id: resetTarget.id, data: { password } });
      setCredentials({ mobile: resetTarget.mobile, password });
      setResetTarget(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = {
      name: String(fd.get('name') || ''),
      mobile: String(fd.get('mobile') || ''),
      password: String(fd.get('password') || ''),
      role: String(fd.get('role') || 'Sales') as Role,
    };
    setBusy(true);
    setError('');
    try {
      await run({ action: 'user.create', data });
      setCredentials({ mobile: data.mobile, password: data.password });
      setCreateOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    if (!credentials) return;
    const text = `Falgus CRM\nMobile: ${credentials.mobile}\nPassword: ${credentials.password}`;
    setError('');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Falgus login', text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message);
      }
    }
  }

  return (
    <>
      <PageHeader
        title={t('Team logins')}
        action={
          <button type="button" className="primary" onClick={() => setCreateOpen(true)}>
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
        {s.users.map((u) => {
          const isLastAdmin = u.active && u.role === 'Admin' && activeAdmins === 1;
          return (
            <div className="list-row" key={u.id} style={{ flexWrap: 'wrap' }}>
              <Avatar name={u.name} size="sm" />
              <div className="list-row-main">
                <span className="list-row-title">{u.name}</span>
                <span className="list-row-sub">
                  {t(u.role)} · {u.mobile}
                </span>
              </div>
              <span className={`chip ${u.active ? 'chip-picked-up' : 'chip-cancelled'}`}>
                {u.active ? t('Active') : t('Disabled')}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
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
      </Card>

      <Sheet
        open={createOpen}
        title={t('Create login')}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="form-stack">
          <div className="field">
            <label htmlFor="team-name">{t('Name')}</label>
            <input id="team-name" name="name" type="text" required />
          </div>
          <div className="field">
            <label htmlFor="team-mobile">{t('Mobile')}</label>
            <input id="team-mobile" name="mobile" type="tel" inputMode="numeric" required />
          </div>
          <div className="field">
            <label htmlFor="team-password">{t('Password')}</label>
            <input id="team-password" name="password" type="password" minLength={10} required />
          </div>
          <div className="field">
            <label htmlFor="team-role">{t('Role')}</label>
            <select id="team-role" name="role" defaultValue="Sales">
              <option value="Sales">{t('Sales')}</option>
              <option value="Ops">{t('Ops')}</option>
              <option value="Admin">{t('Admin')}</option>
            </select>
          </div>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Create login')}
          </button>
        </form>
      </Sheet>

      <Sheet
        open={Boolean(resetTarget)}
        title={t('Reset password')}
        onClose={() => setResetTarget(null)}
      >
        {resetTarget && (
          <form onSubmit={handleReset} className="form-stack">
            <p>
              <strong>{resetTarget.name}</strong> · {resetTarget.mobile}
            </p>
            <p>{t('Reset this password and end active sessions?')}</p>
            <div className="field">
              <label htmlFor="reset-pw">{t('New password')}</label>
              <input id="reset-pw" name="password" type="password" minLength={10} required />
            </div>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? t('Saving…') : t('Confirm reset')}
            </button>
          </form>
        )}
      </Sheet>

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
              <div className="kv-item">
                <span className="kv-label">{t('Mobile')}</span>
                <span className="kv-val tabular">{credentials.mobile}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">{t('Password')}</span>
                <span className="kv-val">{credentials.password}</span>
              </div>
            </div>
            {demo && (
              <Banner tone="warn">
                {t('Demo only: team passwords are simulated. Use the one-tap role logins.')}
              </Banner>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
