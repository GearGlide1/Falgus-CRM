import mongoose, { type ClientSession } from 'mongoose';
import {
  empty,
  apply,
  actor,
  visible,
  gate,
  type State,
  type Command,
} from '../../../packages/shared/src/index.js';

const keys = [
  'users',
  'farmers',
  'orders',
  'payments',
  'activity',
  'prices',
  'emails',
] as const;

const models = Object.fromEntries(
  keys.map((key) => {
    const schema = new mongoose.Schema(
      { _id: String, value: mongoose.Schema.Types.Mixed, position: Number },
      { versionKey: false },
    );
    if (key === 'users' || key === 'farmers') {
      schema.index({ 'value.mobile': 1 }, { unique: true });
    }
    if (key === 'farmers') {
      schema.index({ 'value.by': 1, position: 1 });
      schema.index({ 'value.name': 1 });
    }
    if (key === 'orders' || key === 'payments') {
      schema.index({ 'value.key': 1 }, { unique: true });
    }
    if (key === 'orders') {
      schema.index({ 'value.by': 1, position: 1 });
      schema.index({ 'value.farmerId': 1, position: 1 });
      schema.index({ 'value.status': 1, position: 1 });
      schema.index({ 'value.date': -1, _id: 1 });
      schema.index(
        { 'value.token': 1 },
        { unique: true, partialFilterExpression: { 'value.token': { $gt: '' } } },
      );
      schema.index(
        { 'value.number': 1 },
        { unique: true, partialFilterExpression: { 'value.number': { $gt: '' } } },
      );
      schema.index(
        { 'value.invoice.number': 1 },
        { unique: true, partialFilterExpression: { 'value.invoice.number': { $gt: '' } } },
      );
    }
    if (key === 'payments') schema.index({ 'value.orderId': 1, position: 1 });
    if (key === 'activity') schema.index({ 'value.at': -1, _id: 1 });
    return [key, mongoose.model(key, schema)];
  }),
);

const settingsSchema = new mongoose.Schema(
  {
    _id: String,
    value: mongoose.Schema.Types.Mixed,
    counters: mongoose.Schema.Types.Mixed,
    revision: Number,
  },
  { versionKey: false },
);
const Settings = mongoose.model('settings', settingsSchema);

const rateLimitSchema = new mongoose.Schema(
  {
    _id: String,
    totalHits: { type: Number, default: 0 },
    resetTime: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false },
);
export const RateLimitModel =
  mongoose.models.rateLimits || mongoose.model('rateLimits', rateLimitSchema);

export async function initialize() {
  await Settings.updateOne(
    { _id: 'main' },
    { $setOnInsert: { value: empty().settings, counters: { order: 0, invoice: 0 }, revision: 0 } },
    { upsert: true },
  );
  for (const model of Object.values(models)) await model.init();
  await RateLimitModel.init();
}

export async function state(session?: ClientSession): Promise<State> {
  const s = empty();
  const configQuery = Settings.findById('main').session(session || null).lean();
  const readCollection = (key: typeof keys[number]) =>
    models[key].find().sort({ position: 1 }).session(session || null).lean();
  let config: Awaited<typeof configQuery>;
  let collections: Array<Array<{ value?: unknown }>>;
  if (session) {
    // MongoDB transactions must not run concurrent operations on one session.
    config = await configQuery;
    collections = [];
    for (const key of keys) collections.push(await readCollection(key));
  } else {
    [config, collections] = await Promise.all([
      configQuery,
      Promise.all(keys.map(readCollection)),
    ]);
  }
  if (!config) throw Error('Workspace missing');
  s.settings = config.value;
  s.counters = (config.counters as { order: number; invoice: number } | undefined) || {
    order: 0,
    invoice: 0,
  };
  keys.forEach((key, index) => { (s[key] as unknown[]) = collections[index].map((d) => d.value); });
  return s;
}

export async function userById(id: string): Promise<State['users'][number] | null> {
  const doc = await models.users.findById(id).select({ value: 1 }).lean();
  return doc ? doc.value as State['users'][number] : null;
}

export async function userByMobile(mobile: string): Promise<State['users'][number] | null> {
  const doc = await models.users.findOne({ 'value.mobile': mobile }).select({ value: 1 }).lean();
  return doc ? doc.value as State['users'][number] : null;
}

export async function farmerByMobile(mobile: string): Promise<State['farmers'][number] | null> {
  const doc = await models.farmers.findOne({ 'value.mobile': mobile }).select({ value: 1 }).lean();
  return doc ? doc.value as State['farmers'][number] : null;
}

export async function transact<T>(fn: (s: State) => Promise<T> | T): Promise<T> {
  let result: T;
  await mongoose.connection.transaction(async (session) => {
    await Settings.updateOne({ _id: 'main' }, { $inc: { revision: 1 } }, { session });
    const s = await state(session);
    const before = structuredClone(s);
    result = await fn(s);
    const settingsChanged = JSON.stringify(before.settings) !== JSON.stringify(s.settings);
    const countersChanged = JSON.stringify(before.counters) !== JSON.stringify(s.counters);
    if (settingsChanged || countersChanged) {
      await Settings.updateOne(
        { _id: 'main' },
        {
          $set: {
            ...(settingsChanged ? { value: s.settings } : {}),
            ...(countersChanged ? { counters: s.counters } : {}),
          },
        },
        { session },
      );
    }
    for (const key of keys) {
      const changes = [];
      for (let i = 0; i < s[key].length; i++) {
        const row = s[key][i];
        if (JSON.stringify(row) === JSON.stringify(before[key][i])) continue;
        const id = 'id' in row ? String(row.id) : String(i);
        changes.push({
          updateOne: { filter: { _id: id }, update: { $set: { value: row, position: i } }, upsert: true },
        });
      }
      if (changes.length) await models[key].bulkWrite(changes, { session });
    }
  });
  return result!;
}

export class LiveRepository {
  private readonly cache = new Map<string, { revision: number; expires: number; value: State }>();

  async read(id: string) {
    const config = await Settings.findById('main').select({ revision: 1 }).lean();
    if (!config) throw Error('Workspace missing');
    const cached = this.cache.get(id);
    if (cached && cached.expires > Date.now() && cached.revision === config.revision) {
      return cached.value;
    }
    const s = await state();
    const value = visible(s, actor(s, id));
    if (this.cache.size > 1000) this.cache.clear();
    this.cache.set(id, { revision: config.revision || 0, expires: Date.now() + 60_000, value });
    return value;
  }
  async execute(id: string, c: Command) {
    const result = await transact((s) => apply(s, id, c));
    this.cache.clear();
    return result;
  }
  async gate(token: string, id?: string) {
    const s = await state();
    return gate(s, token, id ? s.users.find((u) => u.id === id && u.active) : undefined);
  }
}
