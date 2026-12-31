import Dexie, { type Table } from 'dexie';
import {
  empty,
  apply,
  actor,
  visible,
  gate,
  type Api,
  type State,
  type Role,
  type Command,
} from '../../../packages/shared/src/index';

const SEED_FARMERS = [
  {
    name: 'Rameshwar Yadav',
    mobile: '0000000101',
    village: 'Kishanpur',
    district: 'Gaya',
    address: 'Ward 4, Near Canal Road',
  },
  {
    name: 'Sunita Devi',
    mobile: '0000000102',
    village: 'Bela Ganj',
    district: 'Gaya',
    address: 'East Tola, Behind School',
  },
  {
    name: 'Mahendra Prasad',
    mobile: '0000000103',
    village: 'Sherghati',
    district: 'Gaya',
    address: 'Main Market Link Road',
  },
  {
    name: 'Kavita Kumari',
    mobile: '0000000104',
    village: 'Bodh Gaya',
    district: 'Gaya',
    address: 'Plot 12, River Side',
  },
  {
    name: 'Dinesh Singh',
    mobile: '0000000105',
    village: 'Tekari',
    district: 'Gaya',
    address: 'South Block, Mandi Road',
  },
  {
    name: 'Rajeshwari Verma',
    mobile: '0000000106',
    village: 'Wazirganj',
    district: 'Gaya',
    address: 'Station Road, Ward 7',
  },
];

function dayOffset(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

export class DemoApi implements Api {
  db: Dexie;
  table: Table<State & { id: number }>;
  userId = '';
  lookups: number[] = [];

  constructor(name = 'falgus-demo') {
    this.db = new Dexie(name);
    this.db.version(1).stores({ state: 'id' });
    this.table = this.db.table('state');
  }

  async init() {
    if (await this.table.get(1)) return;
    const s = empty();
    s.settings.address = 'Industrial Area, Phase 2, Gaya, Bihar (Demo)';
    s.settings.phone = '0000000000';
    s.settings.email = 'demo@falgus.example';
    s.settings.gstin = '10AAAAA0000A1Z5';
    s.settings.bank = 'Demo Bank · Current Account (Fictional)';
    s.settings.upi = 'demo@falgus';

    const seedUsers: { id: Role; name: string; mobile: string; role: Role }[] = [
      { id: 'Sales', name: 'Amit Kumar', mobile: '0000000001', role: 'Sales' },
      { id: 'Ops', name: 'Prakash Narayan', mobile: '0000000002', role: 'Ops' },
      { id: 'Admin', name: 'Neha Sharma', mobile: '0000000003', role: 'Admin' },
    ];
    for (const u of seedUsers) {
      s.users.push({ ...u, active: true });
    }

    const farmerIds = SEED_FARMERS.map((f) =>
      apply(s, 'Sales', { action: 'farmer.create', data: f }),
    );

    // 1. Requested order awaiting approval
    apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-0',
      data: {
        farmerId: farmerIds[0],
        kg: 400,
        date: dayOffset(-1),
        remarks: 'Morning pickup preferred, tractor trolley',
      },
    });

    // 2. Approved order with gate token and vehicle assigned
    const o1 = apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-1',
      data: {
        farmerId: farmerIds[1],
        kg: 650,
        date: dayOffset(0),
        remarks: 'Mushroom bed preparation batch',
      },
    });
    apply(s, 'Ops', { action: 'order.approve', id: o1, data: {} });
    apply(s, 'Sales', {
      action: 'order.vehicle',
      id: o1,
      data: {
        vehicle: 'BR-02-GA-4512',
        vehicleType: 'Tractor trolley',
        driver: 'Raju Yadav',
        driverMobile: '0000000201',
      },
    });

    // 3. Picked up with partial payment (outstanding credit due)
    const o2 = apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-2',
      data: {
        farmerId: farmerIds[2],
        kg: 750,
        date: dayOffset(1),
        remarks: 'Repeat seasonal compost order',
      },
    });
    apply(s, 'Ops', { action: 'order.approve', id: o2, data: {} });
    apply(s, 'Ops', {
      action: 'payment.create',
      id: o2,
      key: 'seed-payment-1',
      data: {
        amount: 500000,
        mode: 'Cash',
        reference: 'CASH-104',
        note: 'Advance received at gate',
      },
    });
    apply(s, 'Ops', {
      action: 'order.pickup',
      id: o2,
      data: {
        loadedKg: 758,
        reason: '7-day approved credit for regular grower',
      },
    });

    // 4. Picked up and fully paid today
    const o3 = apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-3',
      data: {
        farmerId: farmerIds[5],
        kg: 300,
        date: dayOffset(0),
        remarks: 'Full cash settlement',
      },
    });
    apply(s, 'Ops', { action: 'order.approve', id: o3, data: {} });
    apply(s, 'Ops', {
      action: 'payment.create',
      id: o3,
      key: 'seed-payment-2',
      data: {
        amount: 360000,
        mode: 'Bank',
        reference: 'NEFT-88412',
        note: 'Settled before loading',
      },
    });
    apply(s, 'Ops', { action: 'order.pickup', id: o3, data: { loadedKg: 302 } });

    // 5. Rejected order
    const o4 = apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-4',
      data: {
        farmerId: farmerIds[3],
        kg: 1200,
        date: dayOffset(3),
        remarks: 'Urgent bulk request',
      },
    });
    apply(s, 'Ops', {
      action: 'order.reject',
      id: o4,
      data: { reason: 'Batch stock reserved for scheduled pickups this week' },
    });

    // 6. Cancelled order
    const o5 = apply(s, 'Sales', {
      action: 'order.create',
      key: 'seed-5',
      data: {
        farmerId: farmerIds[4],
        kg: 500,
        date: dayOffset(5),
        remarks: 'Soil bed not ready',
      },
    });
    apply(s, 'Sales', {
      action: 'order.cancel',
      id: o5,
      data: { reason: 'Farmer postponed pickup to next week' },
    });

    s.emails.forEach((e) => {
      e.status = 'simulated';
    });
    await this.table.put({ ...s, id: 1 });
  }

  async state() {
    await this.init();
    return (await this.table.get(1))!;
  }

  async login(role: Role) {
    const s = await this.state();
    const u = s.users.find((x) => x.role === role && x.active)!;
    this.userId = u.id;
    sessionStorage.setItem('demo-user', u.id);
    return u;
  }

  async me() {
    this.userId = this.userId || sessionStorage.getItem('demo-user') || '';
    const s = await this.state();
    return s.users.find((x) => x.id === this.userId && x.active) || null;
  }

  async logout() {
    this.userId = '';
    sessionStorage.removeItem('demo-user');
  }

  async read() {
    const s = await this.state();
    return visible(s, actor(s, this.userId));
  }

  async execute(c: Command) {
    await this.init();
    return this.db.transaction('rw', this.table, async () => {
      const s = (await this.table.get(1))!;
      const id = apply(s, this.userId, c);
      s.emails.forEach((e) => {
        e.status = 'simulated';
      });
      await this.table.put(s);
      return id;
    });
  }

  async gate(token: string) {
    const now = Date.now();
    this.lookups = this.lookups.filter((ts) => ts > now - 60000);
    if (this.lookups.length >= 10) {
      throw Error('Too many token checks. Try again in a minute.');
    }
    this.lookups.push(now);
    return gate(await this.state(), token, (await this.me()) || undefined);
  }

  async lookup(mobile: string) {
    const s = await this.state();
    actor(s, this.userId);
    const f = s.farmers.find((x) => x.mobile === mobile);
    return f ? { id: f.id, name: f.name, village: f.village } : null;
  }

  async reset() {
    await this.table.clear();
    await this.logout();
    await this.init();
  }
}

export const api = new DemoApi();
