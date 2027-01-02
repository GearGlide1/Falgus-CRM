import { describe, expect, it } from 'vitest';
import {
  apply,
  bill,
  dayIST,
  due,
  empty,
  filterInvoiceRows,
  gate,
  humanizeError,
  invoiceDateBounds,
  invoiceKpis,
  invoiceRows,
  invoiceStatus,
  orderStatusLabel,
  selectKpis,
  visible,
  type Command,
  type Order,
  type State,
} from '../packages/shared/src/index';

function fixture() {
  const s = empty();
  s.settings.maxKg = 5000;
  for (const role of ['Sales', 'Ops', 'Admin'] as const) {
    s.users.push({ id: role, name: role, mobile: '9999999999', role, active: true });
  }
  s.users.push({ id: 'Sales2', name: 'Other rep', mobile: '8888888888', role: 'Sales', active: true });
  const farmerId = apply(s, 'Sales', {
    action: 'farmer.create',
    data: { name: 'Farmer', mobile: '+91 99999-00001', village: 'Village', district: 'Dist', address: '123 Road' },
  });
  const date = dayIST(new Date().toISOString());
  const id = apply(s, 'Sales', {
    action: 'order.create',
    key: 'order',
    data: { farmerId, kg: 400, date, remarks: '' },
  });
  return { s, id, o: s.orders[0], farmerId };
}

const approve = (s: State, id: string) => apply(s, 'Ops', { action: 'order.approve', id, data: {} });

describe('audit: order lifecycle and money', () => {
  it('approval atomically commits displayed fields at the locked rate', () => {
    const { s, id, o } = fixture();
    s.settings.price = 1500;
    apply(s, 'Ops', { action: 'order.approve', id, data: { kg: 500, date: o.date, remarks: 'Edited in review' } });
    expect(o).toMatchObject({ kg: 500, total: bill(500, 1200, 0), rate: 1200, remarks: 'Edited in review', status: 'Approved' });
  });

  it.each([0, -1, 0.5, 5001, NaN])('invalid approval quantity %s leaves order untouched', (kg) => {
    const { s, id, o } = fixture();
    const before = structuredClone(s);
    expect(() => apply(s, 'Ops', { action: 'order.approve', id, data: { kg, date: o.date } })).toThrow();
    expect(s).toEqual(before);
  });

  it.each([400, 404, 396])('allows loaded weight %s within tolerance', (loadedKg) => {
    const { s, id, o } = fixture();
    approve(s, id);
    apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg, reason: 'Credit approved' } });
    expect(o.status).toBe('Picked up');
    expect(o.total).toBe(480000);
    expect(o.loadedKg).toBe(loadedKg);
  });

  it.each([500, 300, -1, 0])('blocks invalid or unapproved variance %s without mutating state', (loadedKg) => {
    const { s, id } = fixture();
    approve(s, id);
    const before = structuredClone(s);
    expect(() =>
      apply(s, 'Ops', {
        action: 'order.pickup',
        id,
        data: { loadedKg, reason: 'Credit', varianceReason: 'Scale', varianceOverride: true },
      }),
    ).toThrow();
    expect(s).toEqual(before);
  });

  it('requires an explicit Admin override and records its reason', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    expect(() =>
      apply(s, 'Admin', { action: 'order.pickup', id, data: { loadedKg: 500, reason: 'Credit', varianceOverride: true } }),
    ).toThrow();
    apply(s, 'Admin', {
      action: 'order.pickup',
      id,
      data: { loadedKg: 500, reason: 'Credit', varianceOverride: true, varianceReason: 'Verified scale variance' },
    });
    expect(o).toMatchObject({
      status: 'Picked up',
      varianceApprovedBy: 'Admin',
      varianceReason: 'Verified scale variance',
      kg: 400,
      loadedKg: 500,
    });
  });

  it('reconciles KPI dues after payment, reversal, pickup, and rejection (including legacy Cancelled)', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    const payment = apply(s, 'Ops', { action: 'payment.create', id, key: 'payment', data: { amount: 100000, mode: 'Cash' } });
    expect(selectKpis(s.orders).dueAmount).toBe(380000);
    apply(s, 'Ops', { action: 'payment.reverse', id: payment, data: { reason: 'Correction' } });
    expect(selectKpis(s.orders).dueAmount).toBe(480000);
    apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 404, reason: 'Credit' } });
    expect(selectKpis(s.orders)).toMatchObject({ pickedUpKg: 404, dueAmount: 480000 });
    const legacyCancelled = { ...o, id: 'cancelled', status: 'Cancelled' as unknown as Order['status'], received: 100000 };
    const rejected = { ...o, id: 'rejected', status: 'Rejected' as const };
    const kpis = selectKpis([o, legacyCancelled, rejected]);
    expect(kpis.orderedKg).toBe(400);
    expect(kpis.pickedUpKg).toBe(404);
    expect(kpis.dueAmount).toBe([o, legacyCancelled, rejected].reduce((n, x) => n + due(x), 0));
  });

  it('rejected paid order has no collectible balance and keeps payment history and invoice', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    apply(s, 'Ops', { action: 'payment.create', id, key: 'payment', data: { amount: 100000, mode: 'Cash' } });
    apply(s, 'Admin', { action: 'order.reject', id, data: { reason: 'Postponed' } });
    expect(o.status).toBe('Rejected');
    expect(o.rejectedBy).toBe('Admin');
    expect(o.rejectedAt).toBeTruthy();
    expect(due(o)).toBe(0);
    expect(o.received).toBe(100000);
    expect(s.payments).toHaveLength(1);
  });

  it.each(['Requested', 'Approved', 'Picked up', 'Rejected'] as const)(
    'status retains lifecycle %s across payment states',
    (status) => {
      const { o } = fixture();
      for (const received of [0, 100000, o.total]) {
        expect(orderStatusLabel({ ...o, status, received })).toContain(status);
      }
    },
  );

  it('duplicate mobile fails explicitly after normalizing country code', () => {
    const { s } = fixture();
    expect(() =>
      apply(s, 'Sales', { action: 'farmer.create', data: { name: 'Second', mobile: '9999900001', village: 'Village' } }),
    ).toThrow('already registered');
    expect(s.farmers).toHaveLength(1);
  });

  it('validation errors are readable strings without raw Zod JSON', () => {
    const { s } = fixture();
    try {
      apply(s, 'Sales', { action: 'farmer.create', data: { name: 'Name', mobile: 'abc123', village: 'Village' } });
    } catch (e) {
      const message = humanizeError(e);
      expect(message).toContain('Enter a 10-digit mobile number');
      expect(message).not.toContain('invalid_format');
      expect(message).not.toContain('regex');
    }
  });

  it('pickup with unpaid balance and no reason returns a clear message', () => {
    const { s, id } = fixture();
    approve(s, id);
    try {
      apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 400 } });
      throw Error('expected failure');
    } catch (e) {
      const message = humanizeError(e);
      expect(message).toContain('Enter a reason why the balance is still unpaid');
      expect(message).not.toContain('expected string');
    }
  });

  it('blocks editing an approved order below money already received', () => {
    const { s, id } = fixture();
    approve(s, id);
    apply(s, 'Ops', { action: 'payment.create', id, key: 'paid-part', data: { amount: 240000, mode: 'Cash' } });
    expect(() =>
      apply(s, 'Ops', { action: 'order.edit', id, data: { kg: 100, date: s.orders[0].date, remarks: '' } }),
    ).toThrow('Cannot reduce order below money already received');
  });

  it('generates monotonic order and invoice numbers even after array shrinkage', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 400, reason: 'Credit' } });
    const firstOrderNum = o.number;
    const firstInvNum = o.invoice!.number;
    s.orders.pop();
    const secondId = apply(s, 'Sales', {
      action: 'order.create',
      key: 'order-2',
      data: { farmerId: s.farmers[0].id, kg: 100, date: o.date, remarks: '' },
    });
    const second = s.orders.find((x) => x.id === secondId)!;
    expect(second.number).not.toBe(firstOrderNum);
    approve(s, secondId);
    apply(s, 'Ops', { action: 'order.pickup', id: secondId, data: { loadedKg: 100, reason: 'Credit' } });
    expect(second.invoice!.number).not.toBe(firstInvNum);
  });
});

describe('audit: authorization, Ops scoping, closed orders, and gate', () => {
  it('resetting a password also clears the account lockout', () => {
    const { s } = fixture();
    s.users[0].failedLogins = 10;
    s.users[0].lockedUntil = new Date(Date.now() + 600000).toISOString();
    apply(s, 'Admin', { action: 'user.reset', id: 'Sales', data: {} });
    expect(s.users[0].failedLogins).toBe(0);
    expect(s.users[0].lockedUntil).toBeUndefined();
    expect(s.users[0].tokenVersion).toBe(1);
  });

  it('malformed percent-encoded scanned links return a normal not-found error', () => {
    const { s } = fixture();
    expect(() => gate(s, 'https://example.test/gate/%E0%A4%A')).toThrow('Token not found');
  });

  const salesDenied: Command['action'][] = [
    'order.edit',
    'order.approve',
    'order.pickup',
    'order.record.open',
    'payment.create',
    'payment.edit',
    'payment.reverse',
    'price.set',
    'settings.save',
    'user.create',
    'user.toggle',
    'user.reset',
  ];
  it.each(salesDenied)('denies Sales command %s', (action) => {
    const { s, id } = fixture();
    expect(() => apply(s, 'Sales', { action, id, data: {} })).toThrow('Access restricted');
  });

  const opsDenied: Command['action'][] = [
    'farmer.create',
    'farmer.edit',
    'price.set',
    'settings.save',
    'order.record.open',
    'user.create',
    'user.toggle',
    'user.reset',
  ];
  it.each(opsDenied)('denies Ops command %s', (action) => {
    const { s, id, farmerId } = fixture();
    const targetId = action.startsWith('farmer.') ? farmerId : id;
    expect(() => apply(s, 'Ops', { action, id: targetId, data: { name: 'X', mobile: '9999911111', village: 'V', price: 100 } })).toThrow('Access restricted');
  });

  it('Admin price updates do not change already-locked order rates', () => {
    const { s, id, o } = fixture();
    apply(s, 'Admin', { action: 'price.set', data: { price: 1800 } });
    expect(s.settings.price).toBe(1800);
    expect(o.rate).toBe(1200);
    approve(s, id);
    expect(o.rate).toBe(1200);
    expect(o.total).toBe(bill(400, 1200, 0));
  });

  it('rejects removed commands order.token.rotate, order.token.revoke, and order.cancel', () => {
    const { s, id } = fixture();
    approve(s, id);
    for (const removed of ['order.token.rotate', 'order.token.revoke', 'order.cancel']) {
      expect(() =>
        apply(s, 'Admin', { action: removed as Command['action'], id, data: { reason: 'Old client' } }),
      ).toThrow('Unknown action');
    }
  });

  it('keeps historical cancel and gate-pass activity readable', () => {
    const { s, id } = fixture();
    s.activity.push(
      { by: 'Admin', at: new Date().toISOString(), action: 'order.cancel', record: id, before: { status: 'Requested' }, after: { reason: 'Legacy' } },
      { by: 'Ops', at: new Date().toISOString(), action: 'order.token.revoke', record: id, before: {}, after: {} },
      { by: 'Ops', at: new Date().toISOString(), action: 'order.token.rotate', record: id, before: {}, after: {} },
    );
    const view = visible(s, s.users.find((u) => u.role === 'Admin')!).activityView!;
    expect(view.map((a) => a.action)).toContain('order.cancel');
    expect(view.map((a) => a.action)).toContain('order.token.revoke');
    expect(view.map((a) => a.action)).toContain('order.token.rotate');
  });

  it('unified rejection lets Sales withdraw own Requested order only', () => {
    const { s, id, o, farmerId } = fixture();
    const otherId = apply(s, 'Sales2', {
      action: 'farmer.create',
      data: { name: 'Other', mobile: '9999900022', village: 'V2' },
    });
    const otherOrder = apply(s, 'Sales2', {
      action: 'order.create',
      key: 'other-order',
      data: { farmerId: otherId, kg: 100, date: o.date },
    });
    // Sales cannot reject another rep's order
    expect(() =>
      apply(s, 'Sales', { action: 'order.reject', id: otherOrder, data: { reason: 'Nope' } }),
    ).toThrow('Access restricted');
    // Sales can withdraw own Requested order with reason
    apply(s, 'Sales', { action: 'order.reject', id, data: { reason: 'Changed mind' } });
    expect(o.status).toBe('Rejected');
    expect(o.rejectedBy).toBe('Sales');
    expect(o.rejectedAt).toBeTruthy();
    // Sales cannot reject Approved order
    const approvedOrder = apply(s, 'Sales', {
      action: 'order.create',
      key: 'approved-order',
      data: { farmerId, kg: 100, date: o.date },
    });
    approve(s, approvedOrder);
    expect(() =>
      apply(s, 'Sales', { action: 'order.reject', id: approvedOrder, data: { reason: 'Too late' } }),
    ).toThrow('Access restricted');
    // Ops can reject Approved order
    apply(s, 'Ops', { action: 'order.reject', id: approvedOrder, data: { reason: 'Stock issue' } });
    expect(s.orders.find((x) => x.id === approvedOrder)?.status).toBe('Rejected');
  });

  it('scopes Ops visibility to Requested and Approved orders with minimal farmer contact data', () => {
    const { s, id, o } = fixture();
    const opsUser = s.users.find((u) => u.role === 'Ops')!;
    const adminUser = s.users.find((u) => u.role === 'Admin')!;
    const salesUser = s.users.find((u) => u.role === 'Sales')!;

    // Create a second picked-up order and farmer
    const f2 = apply(s, 'Sales2', {
      action: 'farmer.create',
      data: { name: 'Closed Farmer', mobile: '9999900055', village: 'ClosedVill', address: 'Secret', district: 'SecretDist' },
    });
    const o2 = apply(s, 'Sales2', {
      action: 'order.create',
      key: 'closed-order',
      data: { farmerId: f2, kg: 200, date: o.date },
    });
    approve(s, o2);
    apply(s, 'Ops', { action: 'order.pickup', id: o2, data: { loadedKg: 200, reason: 'Credit' } });

    const opsState = visible(s, opsUser);
    expect(opsState.orders.map((x) => x.id)).toEqual([id]);
    expect(opsState.farmers.map((x) => x.id)).toEqual([o.farmerId]);
    expect(opsState.farmers[0].address).toBe('');
    expect(opsState.farmers[0].district).toBe('');
    expect(opsState.payments).toHaveLength(0);

    // Ops cannot record payment against picked-up order
    expect(() =>
      apply(s, 'Ops', { action: 'payment.create', id: o2, key: 'ops-closed-pay', data: { amount: 1000, mode: 'Cash' } }),
    ).toThrow('Access restricted');

    // Admin retains historical access
    expect(visible(s, adminUser).orders).toHaveLength(2);
    expect(visible(s, salesUser).orders.map((x) => x.by)).toEqual(['Sales']);
  });

  it('closes picked-up orders operationally for both Ops and Admin; Open Record is read-only and audited', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 400, reason: 'Credit' } });

    // Both Ops and Admin cannot operationally edit Picked up order
    expect(() =>
      apply(s, 'Admin', { action: 'order.edit', id, data: { kg: 300, date: o.date, remarks: 'Nope' } }),
    ).toThrow('Cannot edit closed order');
    expect(() =>
      apply(s, 'Ops', { action: 'order.edit', id, data: { kg: 300, date: o.date, remarks: 'Nope' } }),
    ).toThrow('Cannot edit closed order');
    expect(() =>
      apply(s, 'Admin', { action: 'order.vehicle', id, data: { vehicle: 'HR01', vehicleType: '', driver: '', driverMobile: '' } }),
    ).toThrow('Order closed');

    // Admin opens historical record (stays Picked up, Ops still cannot see it, still not editable)
    apply(s, 'Admin', { action: 'order.record.open', id, data: {} });
    expect(o.status).toBe('Picked up');
    expect(o.recordOpen).toBe(true);
    expect(o.recordOpenedBy).toBe('Admin');
    expect(o.recordOpenedAt).toBeTruthy();
    expect(s.activity.some((ev) => ev.action === 'order.record.open' && ev.record === id)).toBe(true);
    expect(visible(s, s.users.find((u) => u.role === 'Ops')!).orders).toHaveLength(0);
    expect(() =>
      apply(s, 'Admin', { action: 'order.edit', id, data: { kg: 300, date: o.date, remarks: 'Still locked' } }),
    ).toThrow('Cannot edit closed order');

    // Admin can still settle outstanding balance and revise invoice
    const payId = apply(s, 'Admin', {
      action: 'payment.create',
      id,
      key: 'admin-settle',
      data: { amount: 480000, mode: 'Bank', reference: 'UTR123' },
    });
    expect(due(o)).toBe(0);
    expect(o.invoice?.revisedAt).toBeTruthy();
    apply(s, 'Admin', { action: 'payment.reverse', id: payId, data: { reason: 'Wrong UTR' } });
    expect(due(o)).toBe(480000);
  });

  it('accepts grouped lowercase tokens, omits archived order id for Ops, and blocks invalid verdicts', () => {
    const { s, id, o } = fixture();
    approve(s, id);
    expect(o.token).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    const publicRes = gate(s, o.token.toLowerCase().replace(/(.{4})/, '$1-'));
    expect(publicRes.verdict).toBe('Clear to load');
    expect(Object.keys(publicRes).sort()).toEqual(['date', 'kg', 'name', 'vehicle', 'verdict']);

    o.date = '2020-01-01';
    expect(gate(s, o.token).verdict).toContain('outside pickup window');
    o.status = 'Rejected';
    expect(gate(s, o.token).verdict).toBe('Do not load — rejected');
    o.status = 'Cancelled' as unknown as Order['status'];
    expect(gate(s, o.token).verdict).toBe('Do not load — rejected');
    o.status = 'Picked up';
    expect(gate(s, o.token).verdict).toBe('Already collected');

    const opsGate = gate(s, o.token, s.users.find((u) => u.role === 'Ops')!);
    expect(opsGate.id).toBeUndefined();
    const adminGate = gate(s, o.token, s.users.find((u) => u.role === 'Admin')!);
    expect(adminGate.id).toBe(o.id);
  });
});

describe('sales invoices helpers and IST/FY boundaries', () => {
  it('computes IST day boundaries and Indian financial year ranges accurately', () => {
    // 2026-03-31 18:30:00Z is 2026-04-01 00:00:00 IST (first instant of FY 2026-27)
    expect(dayIST('2026-03-31T18:29:59Z')).toBe('2026-03-31');
    expect(dayIST('2026-03-31T18:30:00Z')).toBe('2026-04-01');

    const march31IST = new Date('2026-03-31T10:00:00Z'); // 15:30 IST on 31 Mar 2026
    expect(invoiceDateBounds('fy', { now: march31IST })).toEqual({ from: '2025-04-01', to: '2026-03-31' });
    expect(invoiceDateBounds('quarter', { now: march31IST })).toEqual({ from: '2026-01-01', to: '2026-03-31' });

    const april1IST = new Date('2026-03-31T18:30:00Z'); // 00:00 IST on 1 Apr 2026
    expect(invoiceDateBounds('fy', { now: april1IST })).toEqual({ from: '2026-04-01', to: '2027-03-31' });
    expect(invoiceDateBounds('quarter', { now: april1IST })).toEqual({ from: '2026-04-01', to: '2026-06-30' });
    expect(invoiceDateBounds('month', { now: april1IST })).toEqual({ from: '2026-04-01', to: '2026-04-30' });
    expect(invoiceDateBounds('custom', { from: '2026-04-01', to: '2026-04-05' })).toEqual({
      from: '2026-04-01',
      to: '2026-04-05',
    });
  });

  it('distinguishes payment status from voided lifecycle and reconciles KPIs', () => {
    const { s, o } = fixture();
    const baseInvoice = { number: 'INV-00001', business: structuredClone(s.settings) };
    const orders: Order[] = [
      { ...o, id: 'paid', status: 'Picked up', pickedAt: '2026-04-02T10:00:00Z', kg: 100, total: 120000, received: 120000, invoice: { ...baseInvoice, number: 'INV-00001' } },
      { ...o, id: 'partial', status: 'Picked up', pickedAt: '2026-04-03T10:00:00Z', kg: 200, total: 240000, received: 100000, invoice: { ...baseInvoice, number: 'INV-00002' } },
      { ...o, id: 'unpaid', status: 'Picked up', pickedAt: '2026-04-04T10:00:00Z', kg: 50, total: 60000, received: 0, invoice: { ...baseInvoice, number: 'INV-00003' } },
      { ...o, id: 'void-unpaid', status: 'Rejected', pickedAt: '2026-04-05T10:00:00Z', kg: 100, total: 120000, received: 0, invoice: { ...baseInvoice, number: 'INV-00004' } },
      { ...o, id: 'void-partial', status: 'Cancelled' as unknown as Order['status'], pickedAt: '2026-04-06T10:00:00Z', kg: 100, total: 120000, received: 30000, invoice: { ...baseInvoice, number: 'INV-00005' } },
    ];

    expect(invoiceStatus(orders[0])).toBe('Paid');
    expect(invoiceStatus(orders[1])).toBe('Partially Paid');
    expect(invoiceStatus(orders[2])).toBe('Unpaid');
    // Crucial: zero collectible due on Rejected/Cancelled must NOT relabel as Paid!
    expect(invoiceStatus(orders[3])).toBe('Unpaid');
    expect(invoiceStatus(orders[4])).toBe('Partially Paid');

    const rows = invoiceRows(orders, s.farmers);
    // Newest first
    expect(rows.map((r) => r.id)).toEqual(['void-partial', 'void-unpaid', 'unpaid', 'partial', 'paid']);
    expect(rows[0].voided).toBe(true);
    expect(rows[0].balance).toBe(0);
    expect(rows[0].received).toBe(30000);

    // KPIs exclude voided rows so sales = paid + due
    const kpis = invoiceKpis(rows);
    expect(kpis).toEqual({
      totalSales: 420000,
      amountPaid: 220000,
      amountDue: 200000,
      totalCompostKg: 350,
    });
    expect(kpis.amountPaid + kpis.amountDue).toBe(kpis.totalSales);

    // Custom date filter includes full end date in IST
    const filtered = filterInvoiceRows(rows, 'custom', 'All', { from: '2026-04-02', to: '2026-04-03' });
    expect(filtered.map((r) => r.id)).toEqual(['partial', 'paid']);
  });
});
