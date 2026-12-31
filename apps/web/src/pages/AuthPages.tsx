import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ScanLine,
  Eye,
  EyeOff,
  Phone,
  CameraOff,
  ExternalLink,
  Languages,
} from 'lucide-react';
import type { Gate, Role } from '../../../../packages/shared/src/index';
import { api, demo } from '../api';
import { t } from '../i18n';
import { formatDateShort } from '../utils/format';
import { Banner, Card, PageHeader } from '../components/ui';

export function GateCheckView({
  standalone = false,
  online = true,
}: {
  standalone?: boolean;
  online?: boolean;
}) {
  const [token, setToken] = useState('');
  const [result, setResult] = useState<Gate | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  async function verify(code: string) {
    const clean = code.trim();
    if (!clean) return;
    if (!online && !demo) {
      setError(t('Offline · Reconnect before saving.'));
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await api.gate(clean));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function startCamera() {
    setError('');
    if (!videoRef.current) return;
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      const reader = new BrowserQRCodeReader();
      setScanning(true);
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        async (res) => {
          if (res) {
            controls.stop();
            stopRef.current = null;
            setScanning(false);
            const text = res.getText();
            setToken(text);
            await verify(text);
          }
        },
      );
      const timer = setTimeout(() => {
        controls.stop();
        stopRef.current = null;
        setScanning(false);
      }, 60000);
      stopRef.current = () => {
        clearTimeout(timer);
        controls.stop();
      };
    } catch (e) {
      setScanning(false);
      setError((e as Error).message || 'Camera permission denied.');
    }
  }

  function stopCamera() {
    stopRef.current?.();
    stopRef.current = null;
    setScanning(false);
  }

  const content = (
    <div className="form-stack">
      {!standalone && <PageHeader title={t('Gate check')} />}
      {standalone && (
        <div>
          <h1>{t('Gate check')}</h1>
          <p>{t('Enter the token on the farmer’s gate pass.')}</p>
        </div>
      )}

      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <form
        className="form-stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void verify(token);
        }}
      >
        <div className="field">
          <label htmlFor="gate-token">{t('Gate token')}</label>
          <input
            id="gate-token"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value.toUpperCase())}
            placeholder="e.g. A1B2C3D4E5"
            autoCapitalize="characters"
            required
          />
        </div>
        <div className="action-row">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Loading') : t('Check token')}
          </button>
          {!scanning ? (
            <button type="button" onClick={startCamera}>
              <ScanLine size={16} />
              {t('Scan QR')}
            </button>
          ) : (
            <button type="button" onClick={stopCamera}>
              <CameraOff size={16} />
              {t('Stop camera')}
            </button>
          )}
        </div>
      </form>

      <video
        ref={videoRef}
        className="gate-video"
        muted
        playsInline
        style={{ display: scanning ? 'block' : 'none' }}
      />

      {result && (
        <div className={`gate-result ${result.verdict === 'Clear to load' ? 'ok' : ''}`}>
          <h2>{t(result.verdict)}</h2>
          <h3>{result.name}</h3>
          <p className="tabular">
            {result.kg.toLocaleString('en-IN')} kg · {formatDateShort(result.date)}
          </p>
          <p>{result.vehicle || t('Vehicle not assigned')}</p>
          {(result.farmerPhone || result.driverPhone || result.id) && (
            <div className="action-row" style={{ marginTop: 6 }}>
              {result.farmerPhone && (
                <a className="btn btn-sm" href={`tel:${result.farmerPhone}`}>
                  <Phone size={15} />
                  {t('Call farmer')}
                </a>
              )}
              {result.driverPhone && (
                <a className="btn btn-sm" href={`tel:${result.driverPhone}`}>
                  <Phone size={15} />
                  {t('Call driver')}
                </a>
              )}
              {result.id && (
                <Link className="btn btn-sm primary" to={`/order/${result.id}`}>
                  <ExternalLink size={15} />
                  {t('Open order')}
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return standalone ? content : <Card>{content}</Card>;
}

export function EntryPage({
  page,
  hindi,
  initialRole,
  onToggleLanguage,
  onLogin,
  bannerMessage,
}: {
  page: string;
  hindi: boolean;
  initialRole: Role;
  onToggleLanguage: () => void;
  onLogin: (role: Role, mobile?: string, password?: string) => Promise<void>;
  bannerMessage?: string;
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleDemoLogin(r: Role) {
    setBusy(true);
    setError('');
    try {
      await onLogin(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLiveLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onLogin(role, mobile.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="entry">
      <div className="entry-topbar">
        <button type="button" className="entry-lang" onClick={onToggleLanguage}>
          <Languages size={16} />
          {hindi ? 'English' : 'हिन्दी'}
        </button>
      </div>

      <div className="entry-card">
        <div className="entry-brand">
          <img src="/logo.png" alt="Falgu’s" />
          <div>
            <div className="entry-brand-name">Falgu’s CRM</div>
            <small>{demo ? `COMPOST OPS · ${t('DEMO')}` : 'COMPOST OPS'}</small>
          </div>
        </div>

        {(bannerMessage || error) && (
          <Banner tone="error" onDismiss={() => setError('')}>
            {error || bannerMessage}
          </Banner>
        )}

        {page === 'gate' ? (
          <>
            <GateCheckView standalone />
            <Link to="/" className="btn btn-ghost">
              {t('Back')}
            </Link>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h1>{t('Good growth starts here.')}</h1>
              <p>{t('Farmers, orders, and pickups in one place.')}</p>
            </div>

            {demo ? (
              <div className="role-list">
                {(['Sales', 'Ops', 'Admin'] as Role[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="role-btn"
                    disabled={busy}
                    onClick={() => handleDemoLogin(r)}
                  >
                    <span>{t(`${r} team`)}</span>
                    <ArrowUpRight size={18} strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            ) : (
              <form className="form-stack" onSubmit={handleLiveLogin}>
                <div className="field">
                  <label htmlFor="login-role">{t('Role')}</label>
                  <select
                    id="login-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                  >
                    <option value="Sales">{t('Sales')}</option>
                    <option value="Ops">{t('Ops')}</option>
                    {page === 'admin' && <option value="Admin">{t('Admin')}</option>}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="login-mobile">{t('Mobile')}</label>
                  <input
                    id="login-mobile"
                    type="tel"
                    inputMode="numeric"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="login-password">{t('Password')}</label>
                  <div className="password-wrap">
                    <input
                      id="login-password"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      aria-label={showPw ? t('Hide password') : t('Show password')}
                      onClick={() => setShowPw((v) => !v)}
                    >
                      {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? t('Loading') : t('Sign in')}
                </button>
              </form>
            )}

            <Link
              to="/gate"
              className="btn"
              style={{ justifyContent: 'center', width: '100%' }}
            >
              <ScanLine size={18} strokeWidth={1.75} />
              {t('Gate check · no login needed')}
            </Link>
          </>
        )}

        <small>{t('Falgu’s / Swadesh Agro Solution Private Limited')}</small>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <Card>
      <div className="empty-state">
        <h1>{t('Page not found')}</h1>
        <p>{t('This page does not exist.')}</p>
        <Link to="/home" className="primary btn">
          {t('Go home')}
        </Link>
      </div>
    </Card>
  );
}
