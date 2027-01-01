import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { initialize, transact } from './store.js';
import { autoPassword, phone } from '../../../packages/shared/src/index.js';

const [mobileArg, nameArg = 'Admin'] = process.argv.slice(2);
const mobile = phone.parse(mobileArg || process.env.DEFAULT_ADMIN_MOBILE || '8527290989');
const name = (nameArg || process.env.DEFAULT_ADMIN_NAME || 'Anurag').trim();

await mongoose.connect(process.env.MONGODB_URI!);
await initialize();
const hash = await bcrypt.hash(autoPassword(mobile), 12);
await transact((s) => {
  const existing = s.users.find((u) => u.mobile === mobile);
  if (existing) {
    if (existing.role !== 'Admin') throw Error('Existing user is not Admin');
    existing.name = name;
    existing.passwordHash = hash;
    existing.active = true;
    existing.tokenVersion = (existing.tokenVersion || 0) + 1;
  } else {
    s.users.push({
      id: crypto.randomUUID(),
      name,
      mobile,
      role: 'Admin',
      active: true,
      passwordHash: hash,
      tokenVersion: 0,
    });
  }
});
await mongoose.disconnect();
console.info(`Admin ready: ${name} (${mobile})`);
