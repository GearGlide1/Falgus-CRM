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
    if (key === 'orders' || key === 'payments') {
      schema.index({ 'value.key': 1 }, { unique: true });
    }
    if (key === 'orders') {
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
  const config = await Settings.findById('main')
    .session(session || null)
    .lean();
  if (!config) throw Error('Workspace missing');
  s.settings = config.value;
  s.counters = (config.counters as { order: number; invoice: number } | undefined) || {
    order: 0,
    invoice: 0,
  };
  for (const key of keys) {
    const docs = await models[key]
      .find()
      .sort({ position: 1 })
      .session(session || null)
      .lean();
    (s[key] as unknown[]) = docs.map((d) => d.value);
  }
  return s;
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
  async read(id: string) {
    const s = await state();
    return visible(s, actor(s, id));
  }
  async execute(id: string, c: Command) {
    return transact((s) => apply(s, id, c));
  }
  async gate(token: string, id?: string) {
    const s = await state();
    return gate(s, token, id ? s.users.find((u) => u.id === id && u.active) : undefined);
  }
}
