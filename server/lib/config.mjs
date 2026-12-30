// Konfigurasi server Mantuba dari environment. Semua path absolut.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve, join } from 'node:path';

export function loadConfig(env = process.env) {
  const root = resolve(env.MANTUBA_ROOT || new URL('../..', import.meta.url).pathname);
  const dataDir = resolve(env.MANTUBA_DATA || join(root, 'server-data'));
  mkdirSync(dataDir, { recursive: true });
  const secretFile = join(dataDir, 'session-secret');
  let secret = env.SESSION_SECRET || '';
  if (!secret) {
    if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600 });
    secret = readFileSync(secretFile, 'utf8').trim();
  }
  return {
    root,
    dataDir,
    port: Number(env.PORT || 4330),
    host: env.HOST || '127.0.0.1',
    contentDir: join(root, 'src/content/buku'),
    siteFile: join(root, 'src/data/site.json'),
    uploadDir: join(root, 'public/images/uploads'),
    distDir: join(root, 'dist'),
    usersFile: join(dataDir, 'users.json'),
    trashDir: join(dataDir, 'sampah'),
    secret,
    googleClientId: env.GOOGLE_CLIENT_ID || '',
    // Cookie Secure bila situs dibuka lewat HTTPS (tunnel/proxy). Bisa dipaksa lewat COOKIE_SECURE=1/0.
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === '1' : null,
    autoBuild: env.AUTO_BUILD !== '0',
    gitCommit: env.GIT_COMMIT !== '0',
  };
}
