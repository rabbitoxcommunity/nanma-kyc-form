import 'server-only';

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const env = {
  get appUrl() { return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, ''); },
  get mongoUri() { return need('MONGODB_URI'); },
  get sessionSecret() {
    const s = need('SESSION_SECRET');
    if (s.length < 24) throw new Error('SESSION_SECRET must be at least 24 characters.');
    return s;
  },
  get storageDir() { return process.env.STORAGE_DIR || './storage'; },
  get refPrefix() { return process.env.REF_PREFIX || 'NMT-KYC'; },
  get isProd() { return process.env.NODE_ENV === 'production'; },
  get secureCookies() { return (process.env.APP_URL || '').startsWith('https://'); },
};
