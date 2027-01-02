import { Form } from '../components/Form';
import { humanizeError, normalizeMobile, normalizeToken } from '../../../../packages/shared/src/index';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ScanLine,
  Eye,
  EyeOff,
  Phone,
  CameraOff,
  ExternalLink,
  Languages,
  CheckCircle2,
  Ban,
  ShieldCheck,
  Users,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import type { Gate, Role } from '../../../../packages/shared/src/index';
import { api } from '../api';
import { t } from '../i18n';
import { formatDateShort } from '../utils/format';
import { Banner, Card, PageHeader } from '../components/ui';

export function AuthLoadingScreen() {
  return (
    <div className="auth-loading" role="status" aria-live="polite" aria-busy="true">
      <div className="auth-loading-inner">
        <img src="/logo.png" alt="Falgu’s CRM" className="auth-loading-logo" />
        <div className="auth-loading-bar" aria-hidden="true">
          <span />
        </div>
        <p>{t('Verifying session…')}</p>
      </div>
    </div>
  );
}

export function GateCheckView({
  standalone = false,
  online = true,
  initialToken,
}: {
  standalone?: boolean;
  online?: boolean;
  initialToken?: string;
}) {
  const [token, setToken] = useState(initialToken ? normalizeToken(initialToken) : '');
  const [result, setResult] = useState<Gate | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const cameraRun = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const autoChecked = useRef('');

  useEffect(() => {
    const runRef = cameraRun;
    const stopActiveRef = stopRef;
    return () => {
      runRef.current += 1;
      stopActiveRef.current?.();
      stopActiveRef.current = null;
    };
  }, []);

  async function verify(code: string) {
    const clean = normalizeToken(code);
    if (!clean) {
      setError(t('Enter a gate token.'));
      return;
    }
    if (!online) {
      setError(t('Offline · Reconnect before saving.'));
      return;
    }
    setToken(clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean);
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await api.gate(clean));
    } catch (e) {
      setError(humanizeError(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialToken && autoChecked.current !== initialToken) {
      autoChecked.current = initialToken;
      void verify(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  function stopCamera() {
    cameraRun.current++;
    stopRef.current?.();
    stopRef.current = null;
    setScanning(false);
  }

  async function startCamera() {
    if (!window.isSecureContext) {
      setError(t('Camera needs a secure HTTPS connection. Type the gate token instead.'));
      return;
    }
    const run = ++cameraRun.current;
    setError('');
    setResult(null);
    setScanning(true);
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (run !== cameraRun.current || !videoRef.current) return;
      const reader = new BrowserQRCodeReader();
      const onDecode = async (
        res: { getText(): string } | undefined,
        _err: unknown,
        controls: { stop(): void },
      ) => {
        if (!res || run !== cameraRun.current) return;
        controls.stop();
        stopCamera();
        const text = res.getText();
        await verify(text);
      };
      let controls: { stop(): void };
      try {
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false },
          videoRef.current,
          onDecode,
        );
      } catch {
        controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, onDecode);
      }
      if (run !== cameraRun.current) {
        controls.stop();
        return;
      }
      const timer = setTimeout(stopCamera, 60000);
      stopRef.current = () => {
        clearTimeout(timer);
        controls.stop();
      };
    } catch (e) {
      if (run !== cameraRun.current) return;
      stopCamera();
      const name = (e as DOMException).name;
      setError(
        t(
          name === 'NotAllowedError'
            ? 'Camera permission is blocked. Allow camera access for this site, or type the gate token.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera found on this device. Type the gate token instead.'
              : 'Could not start the camera. Type the gate token instead.',
        ),
      );
    }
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

      <Form
        className="form-stack"
        hidden={scanning}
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
            placeholder="ABCD-2345"
            autoCapitalize="characters"
            autoFocus
            required
          />
        </div>
        <div className="action-row">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Loading') : t('Check token')}
          </button>
          {!scanning ? (
            <button type="button" onClick={startCamera}>
              <ScanLine size={16} strokeWidth={1.75} />
              {t('Scan QR')}
            </button>
          ) : (
            <button type="button" onClick={stopCamera}>
              <CameraOff size={16} strokeWidth={1.75} />
              {t('Stop camera')}
            </button>
          )}
        </div>
      </Form>

      <div className={scanning ? `gate-scanner-stage${standalone ? ' standalone' : ''}` : 'gate-scanner-idle'}>
        {scanning && (
          <button type="button" onClick={stopCamera}>
            <CameraOff size={16} strokeWidth={1.75} />
            {t('Stop camera')}
          </button>
        )}
        <div className="gate-scan-frame">
          <video
            ref={videoRef}
            className="gate-video"
            muted
            playsInline
            autoPlay
            style={{ visibility: scanning ? 'visible' : 'hidden' }}
          />
          {scanning ? (
            <div className="gate-scan-guide" aria-hidden="true" />
          ) : (
            <div className="gate-camera-off">
              <CameraOff size={28} strokeWidth={1.75} />
              <span>{t('Camera off')}</span>
              <small style={{ textAlign: 'center', maxWidth: 150, lineHeight: 1.3 }}>
                {t('Use Scan QR or type the token above.')}
              </small>
            </div>
          )}
        </div>
      </div>

      {result && (
        <div role="status" className={`gate-result ${result.verdict === 'Clear to load' ? 'ok' : 'denied'}`}>
          <h2>
            {result.verdict === 'Clear to load' ? (
              <CheckCircle2 size={28} strokeWidth={1.75} />
            ) : (
              <Ban size={28} strokeWidth={1.75} />
            )}{' '}
            {t(result.verdict)}
          </h2>
          <h3>{result.name}</h3>
          <p className="tabular">
            {result.kg.toLocaleString('en-IN')} kg · {formatDateShort(result.date)}
          </p>
          <p>{result.vehicle || t('Vehicle not assigned')}</p>
          {(result.farmerPhone || result.driverPhone || result.id) && (
            <div className="action-row" style={{ marginTop: 6 }}>
              {result.farmerPhone && (
                <a className="btn btn-sm" href={`tel:${result.farmerPhone}`}>
                  <Phone size={15} strokeWidth={1.75} />
                  {t('Call farmer')}
                </a>
              )}
              {result.driverPhone && (
                <a className="btn btn-sm" href={`tel:${result.driverPhone}`}>
                  <Phone size={15} strokeWidth={1.75} />
                  {t('Call driver')}
                </a>
              )}
              {result.id && (
                <Link className="btn btn-sm primary" to={`/order/${result.id}`}>
                  <ExternalLink size={15} strokeWidth={1.75} />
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

function LoginFormPanel({
  prefix,
  role,
  submitLabel,
  busy,
  onSubmit,
  onClearError,
}: {
  prefix: string;
  role: Role;
  submitLabel: string;
  busy: boolean;
  onSubmit: (role: Role, mobile: string, password: string) => Promise<void>;
  onClearError: () => void;
}) {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanMobile = normalizeMobile(mobile);
    await onSubmit(role, cleanMobile, password);
  }

  return (
    <Form className="form-stack" onSubmit={handleSubmit} onChange={onClearError}>
      <div className="field">
        <label htmlFor={`${prefix}-mobile`}>{t('Mobile number')}</label>
        <input
          id={`${prefix}-mobile`}
          name="mobile"
          type="tel"
          inputMode="numeric"
          autoComplete="username"
          placeholder="10-digit mobile number"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-password`}>{t('Password')}</label>
        <div className="password-wrap">
          <input
            id={`${prefix}-password`}
            name="password"
            type={showPw ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter password"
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
            {showPw ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      <button type="submit" className="primary login-submit-btn" disabled={busy}>
        {busy ? t('Loading') : submitLabel}
      </button>
    </Form>
  );
}

function WelcomeRoleSelection({ onSelect }: { onSelect: (target: 'admin' | 'staff') => void }) {
  return (
    <>
      <div className="entry-heading">
        <h1>{t('Welcome to Falgu CRM')}</h1>
        <p>{t('Please choose your user type to continue.')}</p>
      </div>

      <div className="role-grid">
        <button
          type="button"
          className="role-card role-card-admin"
          onClick={() => onSelect('admin')}
        >
          <span className="role-card-icon" aria-hidden="true">
            <ShieldCheck size={22} strokeWidth={1.75} />
          </span>
          <span className="role-card-copy">
            <span className="role-card-title">{t('Admin')}</span>
            <span className="role-card-desc">
              {t('Manage and oversee your business operations.')}
            </span>
          </span>
          <span className="role-card-cta">
            <span>{t('Continue as Admin')}</span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="role-card role-card-staff"
          onClick={() => onSelect('staff')}
        >
          <span className="role-card-icon" aria-hidden="true">
            <Users size={22} strokeWidth={1.75} />
          </span>
          <span className="role-card-copy">
            <span className="role-card-title">{t('Staff')}</span>
            <span className="role-card-desc">
              {t('Access your workspace and assigned tasks.')}
            </span>
          </span>
          <span className="role-card-cta">
            <span>{t('Continue as Staff')}</span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>
      </div>

      <Link to="/gate" className="btn entry-gate-btn">
        <ScanLine size={18} strokeWidth={1.75} aria-hidden="true" />
        {t('Gate check · no login needed')}
      </Link>
    </>
  );
}

export function EntryPage({
  view,
  initialToken,
  online = true,
  hindi,
  onToggleLanguage,
  onLogin,
  bannerMessage,
}: {
  view: 'welcome' | 'admin-login' | 'staff-login' | 'gate';
  initialToken?: string;
  online?: boolean;
  hindi: boolean;
  onToggleLanguage: () => void;
  onLogin: (role: Role, mobile: string, password: string) => Promise<void>;
  bannerMessage?: string;
}) {
  const nav = useNavigate();
  const [staffRole, setStaffRole] = useState<'Sales' | 'Ops'>('Sales');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prevView, setPrevView] = useState(view);

  if (prevView !== view) {
    setPrevView(view);
    if (error) setError('');
  }

  async function handleLogin(role: Role, mobile: string, password: string) {
    setBusy(true);
    setError('');
    try {
      await onLogin(role, mobile, password);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  const isWelcome = view === 'welcome';

  return (
    <div className="entry">
      <div className={`entry-topbar ${isWelcome ? 'entry-topbar-wide' : ''}`}>
        <button type="button" className="entry-lang" onClick={onToggleLanguage}>
          <Languages size={16} strokeWidth={1.75} aria-hidden="true" />
          {hindi ? 'English' : 'हिन्दी'}
        </button>
      </div>

      <div className={`entry-card ${isWelcome ? 'entry-card-wide' : 'entry-card-form'}`}>
        <div className="entry-brand">
          <img src="/logo.png" alt="Falgu’s" />
          <div>
            <div className="entry-brand-name">Falgu’s CRM</div>
            <small>{t('Compost operations')}</small>
          </div>
        </div>

        {(bannerMessage || error) && (
          <Banner tone="error" onDismiss={() => setError('')}>
            {error || bannerMessage}
          </Banner>
        )}

        {view === 'gate' ? (
          <>
            <GateCheckView standalone online={online} initialToken={initialToken} />
            <Link to="/" className="btn btn-ghost auth-back-btn">
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('Back to role selection')}
            </Link>
          </>
        ) : view === 'welcome' ? (
          <WelcomeRoleSelection
            onSelect={(target) => nav(target === 'admin' ? '/login/admin' : '/login/staff')}
          />
        ) : view === 'admin-login' ? (
          <div className="auth-view-panel">
            <div className="auth-nav-row">
              <Link to="/" className="auth-back-link">
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('Back to role selection')}
              </Link>
            </div>

            <div className="entry-heading">
              <div className="auth-role-badge">
                <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('Admin')}</span>
              </div>
              <h1>{t('Admin login')}</h1>
              <p>{t('Manage and oversee your business operations.')}</p>
            </div>

            <LoginFormPanel
              key="admin"
              prefix="admin"
              role="Admin"
              submitLabel={t('Sign in')}
              busy={busy}
              onSubmit={handleLogin}
              onClearError={() => setError('')}
            />

            <div className="auth-switch-row">
              <span>{t('Signing in as staff?')}</span>
              <Link to="/login/staff" className="auth-switch-link">
                {t('Staff login')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="auth-view-panel">
            <div className="auth-nav-row">
              <Link to="/" className="auth-back-link">
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('Back to role selection')}
              </Link>
            </div>

            <div className="entry-heading">
              <div className="auth-role-badge">
                <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('Staff')}</span>
              </div>
              <h1>{t('Staff login')}</h1>
              <p>{t('Access your workspace and assigned tasks.')}</p>
            </div>

            <div className="field">
              <span className="field-label">{t('Department')}</span>
              <div className="slide-tabs slide-tabs-sub" role="tablist" aria-label={t('Department')}>
                <span
                  className="slide-tabs-thumb"
                  style={{ transform: `translateX(${staffRole === 'Ops' ? '100%' : '0%'})` }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={staffRole === 'Sales'}
                  className={staffRole === 'Sales' ? 'active' : ''}
                  onClick={() => {
                    setStaffRole('Sales');
                    setError('');
                  }}
                >
                  {t('Sales')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={staffRole === 'Ops'}
                  className={staffRole === 'Ops' ? 'active' : ''}
                  onClick={() => {
                    setStaffRole('Ops');
                    setError('');
                  }}
                >
                  {t('Operations')}
                </button>
              </div>
            </div>

            <LoginFormPanel
              key="staff"
              prefix="staff"
              role={staffRole}
              submitLabel={t('Sign in')}
              busy={busy}
              onSubmit={handleLogin}
              onClearError={() => setError('')}
            />

            <div className="auth-switch-row">
              <span>{t('Signing in as admin?')}</span>
              <Link to="/login/admin" className="auth-switch-link">
                {t('Admin login')}
              </Link>
            </div>
          </div>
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
