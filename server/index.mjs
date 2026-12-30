#!/usr/bin/env node
// Jalankan: node server/index.mjs  (PORT, HOST, GOOGLE_CLIENT_ID, SITE_URL, MANTUBA_DATA — lihat docs/SERVER.md)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from './lib/config.mjs';
import { createApp } from './app.mjs';

const cfg = loadConfig();
const { server, builder, users } = createApp(cfg);
if (!users.all().length) {
  console.warn('[mantuba] Belum ada akun admin. Buat dulu: npm run admin -- tambah <email> "<nama>" admin');
}
if (!existsSync(join(cfg.distDir, 'index.html'))) {
  console.info('[mantuba] dist/ belum ada, membangun situs…');
  builder.run();
}
server.listen(cfg.port, cfg.host, () => console.info(`[mantuba] siap di http://${cfg.host}:${cfg.port} (admin: /admin/)`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
