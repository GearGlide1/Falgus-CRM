import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { initialize, state, transact } from './store.js';
import { autoPassword, phone } from '../../../packages/shared/src/index.js';

await mongoose.connect(process.env.MONGODB_URI!);
await initialize();

const adminMobile = phone.parse(process.env.DEFAULT_ADMIN_MOBILE || '8527290989');
const adminName = (process.env.DEFAULT_ADMIN_NAME || 'Anurag').trim();
const current = await state();
if (!current.users.some((u) => u.mobile === adminMobile)) {
  const hash = await bcrypt.hash(autoPassword(adminMobile), 12);
  await transact((s) => {
    if (s.users.some((u) => u.mobile === adminMobile)) return;
    s.users.push({
      id: crypto.randomUUID(),
      name: adminName,
      mobile: adminMobile,
      role: 'Admin',
      active: true,
      passwordHash: hash,
      tokenVersion: 0,
    });
  });
}

await mongoose.disconnect();
console.info(`Live workspace initialized with default Admin ${adminName} (${adminMobile}).`);
