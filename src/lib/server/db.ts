import 'server-only';
import mongoose from 'mongoose';
import { env } from './env';

const g = globalThis as unknown as { _mongo?: Promise<typeof mongoose> };

export function db() {
  if (!g._mongo) {
    mongoose.set('strictQuery', true);
    g._mongo = mongoose.connect(env.mongoUri, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 }).catch((err) => {
      g._mongo = undefined;
      throw err;
    });
  }
  return g._mongo;
}
