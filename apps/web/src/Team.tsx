import { useState, type FormEvent } from 'react';
import { UserPlus, KeyRound, Share2, Copy, Check, ShieldOff, ShieldCheck } from 'lucide-react';
import type { State, Command, Role } from '../../../packages/shared/src/index';
import { demo } from './api';
import { t } from './i18n';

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
  const [credentials, setCredentials] = useState<{ mobile: string; password: string } | null>(null);

  const activeAdmins = s.users.filter((x) => x.active && x.role === 'Admin').length;

  async function handleToggle(id: string) {
    if (!confirm(t('Change this login’s access?'))) return;
    setError('');
    try {
      await run({ action: 'user.toggle', id, data: {} });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleReset(e: FormEvent<HTMLFormElement>, id: string, mobile: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const password = String(new FormData(form).get('password') || '');
    if (!confirm(t('Reset this password and end active sessions?'))) return;
    setError('');
    try {
      await run({ action: 'user.reset', id, data: { password } });
      setCredentials({ mobile, password });
      form.reset();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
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
      form.reset();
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
      <h1>{t('Team logins')}</h1>
      <section className="card">
        {s.users.map((u) => {
          const isLastAdmin = u.active && u.role === 'Admin' && activeAdmins === 1;
          return (
            <div className="payment" key={u.id}>
              <strong>{u.name}</strong>
              <small>
                {t(u.role)} · {u.mobile} · {u.active ? t('Active') : t('Disabled')}
              </small>
              <div className="toolbar">
                <button disabled={isLastAdmin} onClick={() => handleToggle(u.id)}>
                  {u.active ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
                  {u.active ? t('Disable') : t('Enable')}
                </button>
                <details>
                  <summary>
                    <KeyRound size={16} /> {t('Reset password')}
                  </summary>
                  <form onSubmit={(e) => handleReset(e, u.id, u.mobile)}>
                    <label>
                      {t('New password')}
                      <input name="password" type="password" minLength={10} required />
                    </label>
                    <button className="primary">{t('Confirm reset')}</button>
                  </form>
                </details>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>{t('Create login')}</h2>
        <form onSubmit={handleCreate}>
          <label>
            {t('Name')}
            <input name="name" type="text" required />
          </label>
          <label>
            {t('Mobile')}
            <input name="mobile" type="tel" required />
          </label>
          <label>
            {t('Password')}
            <input name="password" type="password" minLength={10} required />
          </label>
          <label>
            {t('Role')}
            <select name="role" defaultValue="Sales">
              <option value="Sales">{t('Sales')}</option>
              <option value="Ops">{t('Ops')}</option>
              <option value="Admin">{t('Admin')}</option>
            </select>
          </label>
          <button className="primary" disabled={busy}>
            <UserPlus size={18} />
            {busy ? t('Saving…') : t('Create login')}
          </button>
        </form>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>

      {credentials && (
        <section className="card">
          <h2>{t('Login credentials')}</h2>
          <p>{credentials.mobile}</p>
          <p>{credentials.password}</p>
          {demo && <p>{t('Demo only: team passwords are simulated. Use the one-tap role logins.')}</p>}
          <div className="toolbar">
            <button onClick={handleShare}>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Share2 size={16} />
              ) : copied ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}
              {copied ? t('Copied') : t('Share credentials')}
            </button>
            <button onClick={() => setCredentials(null)}>{t('Dismiss')}</button>
          </div>
        </section>
      )}
    </>
  );
}
