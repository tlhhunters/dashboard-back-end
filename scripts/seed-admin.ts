/** Creates (or resets the password of) the owner account from ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD. */
import { connectDB, disconnectDB } from '../src/config/db';
import { User } from '../src/modules/auth/user.model';
import { hashPassword } from '../src/modules/auth/auth.service';

async function run() {
  const name = process.env.ADMIN_NAME || 'Admin';
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars) in .env');

  await connectDB();
  const passwordHash = await hashPassword(password);
  const existing = await User.findOne({ email });
  if (existing) {
    existing.set({ passwordHash, role: 'owner', active: true, passwordChangedAt: new Date() });
    await existing.save();
    console.log(`✔ Owner updated: ${email}`);
  } else {
    await User.create({ name, email, passwordHash, role: 'owner' });
    console.log(`✔ Owner created: ${email}`);
  }
  await disconnectDB();
}

run().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await disconnectDB();
  process.exit(1);
});
