import { Form } from './components/Form';
import { humanizeError } from '../../../packages/shared/src/index';
import { useState, type FormEvent } from 'react';
import { UserPlus, Search, ArrowRight, Check } from 'lucide-react';
import { bill, money, type State, type Command, type Farmer } from '../../../packages/shared/src/index';
import { api } from './api';
import { t } from './i18n';
import { todayIST } from './utils/format';
import { useUnsavedGuard } from './hooks/useUnsavedGuard';
import { Banner, Card, PageHeader, Sheet } from './components/ui';
import { DatePicker } from './components/DatePicker';

export default function NewOrder({
  s,
  run,
  userId,
}: {
  s: State;
  userId: string;
  run: (c: Command, destination?: string) => Promise<string | undefined>;
}) {
  const draftKey = `order-draft:${userId}`;
  const [step, updateStep] = useState<1 | 2>(()=>localStorage.getItem(`${draftKey}:step`)==='2'?2:1);
  const setStep=(value:1|2)=>{updateStep(value);localStorage.setItem(`${draftKey}:step`,String(value));};
  const [selected, setSelected] = useState(() => localStorage.getItem(`${draftKey}:farmer`) || '');
  const [lookup, setLookup] = useState('');
  const [match, setMatch] = useState<Pick<Farmer, 'id' | 'name' | 'village'> | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) || '{}') as Record<string, string>;
    } catch {
      return {};
    }
  });

  const isDirty = Boolean(selected || draft.kg || draft.date || draft.remarks);
  useUnsavedGuard(isDirty);

  const update = (k: string, v: string) => {
    const next = { ...draft, [k]: v };
    setDraft(next);
    localStorage.setItem(draftKey, JSON.stringify(next));
  };

  const farmers = [
    ...s.farmers,
    ...(match && !s.farmers.some((f) => f.id === match.id) ? [match] : []),
  ];
  const selectedFarmer = farmers.find((f) => f.id === selected);
  const pickupDates = new Set(s.orders.map((o) => o.date));
  const qty = Number(draft.kg) || 0;
  const validQty = Number.isInteger(qty) && qty >= s.settings.minKg && qty <= s.settings.maxKg;
  const estimate = validQty ? bill(qty, s.settings.price, s.settings.gst) : null;

  async function handleLookup() {
    setError('');
    try {
      const f = await api.lookup(lookup.trim());
      setMatch(f);
      if (f) {
        setSelected(f.id);localStorage.setItem(`${draftKey}:farmer`,f.id);
      } else {
        setError(t('No farmer found. Register them below.'));
      }
    } catch (e) {
      setError(humanizeError(e));
    }
  }

  async function handleRegisterFarmer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      const id = await run({ action: 'farmer.create', data });
      if (id) {
        setSelected(id);localStorage.setItem(`${draftKey}:farmer`,id);
        setAdding(false);
      }
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await run(
        {
          action: 'order.create',
          data: {
            farmerId: selected,
            kg: Number(draft.kg),
            date: draft.date || todayIST(),
            remarks: draft.remarks || '',
          },
        },
        '/order/:id',
      );
      localStorage.removeItem(draftKey);
      localStorage.removeItem(`${draftKey}:farmer`);
      localStorage.removeItem(`${draftKey}:step`);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t('New order')}
        backTo={step === 1 ? '/home' : undefined}
        onBack={step === 2 ? () => setStep(1) : undefined}
        badge={
          <span className="chip chip-approved">
            {t('Step')} {step} / 2
          </span>
        }
      />

      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: step === 1 ? '50%' : '100%' }} />
      </div>

      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      {step === 1 ? (
        <div className="form-stack">
          <Card>
            <div className="form-stack">
              <h2>{t('Choose a farmer')}</h2>

              <div className="field">
                <label htmlFor="lookup-mobile">{t('Find by mobile')}</label>
                <div className="inline-input-row">
                  <input
                    id="lookup-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10-digit mobile"
                    value={lookup}
                    onChange={(e) => setLookup(e.target.value)}
                  />
                  <button type="button" onClick={handleLookup}>
                    <Search size={16} />
                    {t('Find farmer')}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="farmer-select">{t('Farmer')}</label>
                <select
                  id="farmer-select"
                  aria-label="Farmer"
                  value={selected}
                  onChange={(e) => { setSelected(e.target.value); localStorage.setItem(`${draftKey}:farmer`, e.target.value); }}
                >
                  <option value="">{t('Select a farmer')}</option>
                  {farmers.map((f) => (
                    <option value={f.id} key={f.id}>
                      {f.name} · {f.village}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <button type="button" onClick={() => setAdding(true)}>
                  <UserPlus size={16} />
                  {t('Register farmer')}
                </button>
              </div>
            </div>
          </Card>

          <div className="sticky-footer">
            {!selected && <small>{t('Select a farmer to continue.')}</small>}
            <button
              type="button"
              className="primary"
              disabled={!selected}
              onClick={() => setStep(2)}
            >
              {t('Continue')}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        <Form onSubmit={handleSubmitOrder} className="form-stack">
          <Card>
            <div className="form-stack">
              {selectedFarmer && (
                <div>
                  <small>{t('Farmer')}</small>
                  <h3>{selectedFarmer.name}</h3>
                  <small>{selectedFarmer.village}</small>
                </div>
              )}

              <div className="field">
                <label htmlFor="order-kg">{t('Quantity (kg)')}</label>
                <input
                  id="order-kg"
                  className="input-lg"
                  type="number"
                  inputMode="decimal"
                  value={draft.kg || ''}
                  onChange={(e) => update('kg', e.target.value)}
                  min={s.settings.minKg}
                  max={s.settings.maxKg}
                  step="1"
                  required
                />
                <small>{t('Whole kilograms within settings limits')}: {s.settings.minKg}–{s.settings.maxKg} kg</small>
                <div className="filter-chips" style={{ marginTop: 6 }}>
                  {[250, 500, 1000, 2000].filter(n => n >= s.settings.minKg && n <= s.settings.maxKg).map((n) => (
                    <button
                      type="button"
                      key={n}
                      className="filter-pill"
                      aria-pressed={qty === n}
                      onClick={() => update('kg', String(n))}
                    >
                      {n} kg
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="order-date">{t('Pickup date')}</label>
                  <DatePicker
                    id="order-date"
                    name="date"
                    value={draft.date || todayIST()}
                    onChange={(v) => update('date', v)}
                    activityDates={pickupDates}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="order-remarks">{t('Remarks')}</label>
                  <input
                    id="order-remarks"
                    type="text"
                    value={draft.remarks || ''}
                    onChange={(e) => update('remarks', e.target.value)}
                    placeholder="Optional note"
                  />
                </div>
              </div>

              <div
                style={{
                  padding: 16,
                  borderRadius: 10,
                  background: 'var(--surface-inset)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <small>
                  {t('Estimated total')} · {money(s.settings.price)} / kg · GST {s.settings.gst}%
                </small>
                <div className="money-due tabular">{estimate === null ? '—' : money(estimate)}</div>
              </div>
            </div>
          </Card>

          <div className="sticky-footer">
            <button type="button" onClick={() => setStep(1)}>
              {t('Back')}
            </button>
            <button type="submit" className="primary" disabled={busy}>
              <Check size={16} />
              {busy ? t('Submitting…') : t('Submit order')}
            </button>
          </div>
        </Form>
      )}

      <Sheet
        open={adding}
        title={t('Register farmer')}
        onClose={() => setAdding(false)}
      >
        <Form onSubmit={handleRegisterFarmer} className="form-stack">
          <div className="field">
            <label htmlFor="reg-name">{t('Farmer name')}</label>
            <input id="reg-name" name="name" required />
          </div>
          <div className="field">
            <label htmlFor="reg-mobile">{t('Mobile number')}</label>
            <input
              id="reg-mobile"
              name="mobile"
              type="tel"
              inputMode="numeric"
              defaultValue={lookup}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="reg-village">{t('Village')}</label>
            <input id="reg-village" name="village" required />
          </div>
          <div className="field">
            <label htmlFor="reg-district">{t('District')}</label>
            <input id="reg-district" name="district" />
          </div>
          <div className="field">
            <label htmlFor="reg-address">{t('Address')}</label>
            <input id="reg-address" name="address" />
          </div>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save farmer')}
          </button>
        </Form>
      </Sheet>
    </>
  );
}
