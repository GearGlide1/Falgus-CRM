import { money, type ActivityChange } from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import { formatDateShort } from './format';

export const ACTIVITY_ACTION_TITLES: Record<string, string> = {
  'farmer.create': 'Farmer registered',
  'farmer.edit': 'Farmer updated',
  'order.create': 'Order created',
  'order.edit': 'Order updated',
  'order.vehicle': 'Vehicle updated',
  'order.approve': 'Order approved',
  'order.token.rotate':'Gate pass replaced',
  'order.token.revoke':'Gate pass revoked',
  'order.reject': 'Order rejected',
  'order.cancel': 'Order cancelled',
  'order.pickup': 'Order picked up',
  'order.record.open': 'Historical record opened',
  'payment.create': 'Payment recorded',
  'payment.edit': 'Payment updated',
  'payment.reverse': 'Payment reversed',
  'price.set': 'Price updated',
  'settings.save': 'Settings updated',
  'user.create': 'Team member added',
  'user.toggle': 'Team access changed',
  'user.reset': 'Password reset',
  'invoice.resend': 'Invoice email resent',
};

type FieldFormat =
  | 'text'
  | 'kg'
  | 'currency'
  | 'rate'
  | 'percent'
  | 'date'
  | 'status'
  | 'boolean'
  | 'photo';

interface FieldSpec {
  label: string;
  format: FieldFormat;
}

/**
 * Single central mapping of canonical activity field keys to display labels and formatters.
 * Unmapped keys are intentionally hidden (never dumped as raw JSON).
 */
export const ACTIVITY_FIELD_CONFIG: Record<string, FieldSpec> = {
  farmer: { label: 'Farmer', format: 'text' },
  name: { label: 'Name', format: 'text' },
  legalName: { label: 'legalName', format: 'text' },
  mobile: { label: 'Mobile', format: 'text' },
  village: { label: 'Village', format: 'text' },
  district: { label: 'District', format: 'text' },
  address: { label: 'Address', format: 'text' },
  phone: { label: 'phone', format: 'text' },
  email: { label: 'email', format: 'text' },
  gstin: { label: 'gstin', format: 'text' },
  pan: { label: 'pan', format: 'text' },
  bank: { label: 'bank', format: 'text' },
  upi: { label: 'upi', format: 'text' },
  paymentNote: { label: 'paymentNote', format: 'text' },
  orderPrefix: { label: 'orderPrefix', format: 'text' },
  invoicePrefix: { label: 'invoicePrefix', format: 'text' },
  recipients: { label: 'recipients', format: 'text' },
  invoiceNumber: { label: 'Invoice number', format: 'text' },
  kg: { label: 'Quantity', format: 'kg' },
  loadedKg: { label: 'Loaded weight (kg)', format: 'kg' },
  minKg: { label: 'minKg', format: 'kg' },
  maxKg: { label: 'maxKg', format: 'kg' },
  date: { label: 'Date', format: 'date' },
  remarks: { label: 'Remarks', format: 'text' },
  reason: { label: 'Reason', format: 'text' },
  varianceReason:{label:'Weight variance reason',format:'text'},
  varianceApprovedBy:{label:'Weight override approved by',format:'text'},
  gatePass:{label:'Gate pass',format:'text'},
  note: { label: 'Note', format: 'text' },
  reference: { label: 'Reference', format: 'text' },
  cancelledBy: { label: 'Cancelled by', format: 'text' },
  rejectedBy: { label: 'Rejected by', format: 'text' },
  recordOpen: { label: 'Record status', format: 'text' },
  vehicle: { label: 'vehicle', format: 'text' },
  vehicleType: { label: 'vehicleType', format: 'text' },
  driver: { label: 'driver', format: 'text' },
  driverMobile: { label: 'driverMobile', format: 'text' },
  mode: { label: 'Mode', format: 'status' },
  status: { label: 'Status', format: 'status' },
  role: { label: 'Role', format: 'status' },
  amount: { label: 'Amount', format: 'currency' },
  price: { label: 'Price', format: 'rate' },
  gst: { label: 'gst', format: 'percent' },
  active: { label: 'Status', format: 'boolean' },
  photo: { label: 'Payment photo', format: 'photo' },
  logo: { label: 'Business logo', format: 'photo' },
};

export function getActivityTitle(action: string): string {
  const key = ACTIVITY_ACTION_TITLES[action] || 'Activity recorded';
  return t(key);
}

export function formatActivityValue(
  format: FieldFormat,
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined || value === '') return '—';
  switch (format) {
    case 'kg':
      return `${Number(value).toLocaleString('en-IN')} kg`;
    case 'currency':
      return money(Number(value));
    case 'rate':
      return `${money(Number(value))} / kg`;
    case 'percent':
      return `${value}%`;
    case 'date':
      return formatDateShort(String(value));
    case 'status':
      return t(String(value));
    case 'boolean':
      return value ? t('Active') : t('Disabled');
    case 'photo':
      return value === 'updated' ? t('Updated') : t('Attached');
    case 'text':
    default: {
      const str = String(value);
      if (str === 'Unknown farmer' || str === 'Unknown user' || str === 'Unknown order') {
        return t(str);
      }
      return str;
    }
  }
}

export function formatActivityChange(change: ActivityChange): {
  label: string;
  kind: ActivityChange['kind'];
  before?: string;
  after?: string;
} | null {
  const spec = ACTIVITY_FIELD_CONFIG[change.field];
  if (!spec) return null; // Never show unmapped/internal keys
  const label = t(spec.label);
  if (change.kind === 'added') {
    return {
      label,
      kind: 'added',
      after: formatActivityValue(spec.format, change.after),
    };
  }
  if (change.kind === 'removed') {
    return {
      label,
      kind: 'removed',
      before: formatActivityValue(spec.format, change.before),
    };
  }
  return {
    label,
    kind: 'changed',
    before: formatActivityValue(spec.format, change.before),
    after: formatActivityValue(spec.format, change.after),
  };
}
