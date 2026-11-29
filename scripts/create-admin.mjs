// Creates or replaces the single admin login.
// Usage: npm run admin:create -- admin@example.com 'a-strong-password'
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { readFileSync, existsSync } from 'fs';

if (!process.env.MONGODB_URI && existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const [email, password] = process.argv.slice(2);
if (!email || !password) { console.error("Usage: npm run admin:create -- admin@example.com 'password'"); process.exit(1); }
if (password.length < 8) { console.error('Password needs at least 8 characters.'); process.exit(1); }

await mongoose.connect(process.env.MONGODB_URI);
const admins = mongoose.connection.collection('admins');
const passwordHash = await bcrypt.hash(password, 12);
const existing = await admins.findOne({});
if (existing) {
  await admins.updateOne({ _id: existing._id }, { $set: { email: email.toLowerCase(), passwordHash, updatedAt: new Date() }, $inc: { sessionVersion: 1 } });
  await admins.deleteMany({ _id: { $ne: existing._id } });
  console.log(`Admin login updated: ${email}`);
} else {
  await admins.insertOne({ email: email.toLowerCase(), passwordHash, sessionVersion: 1, createdAt: new Date(), updatedAt: new Date() });
  console.log(`Admin login created: ${email}`);
}
await mongoose.disconnect();
