// Server Mantuba: situs statis (dist/) + panel admin (/admin) + API admin (/api/admin/*).
import { createServer } from 'node:http';
import { writeFileSync, mkdirSync, readdirSync, statSync, unlinkSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Users, buatSesi, bacaSesi, cekPassword, RateLimit, HttpError, publik, verifikasiGoogle } from './lib/auth.mjs';
import { Content, bacaSite, simpanSite, slugify, TOPIK, JENJANG } from './lib/content.mjs';
import { Builder, gitCommit } from './lib/build.mjs';
import { serveStatic } from './lib/static.mjs';

const ADMIN_DIR = new URL('./admin/', import.meta.url).pathname;
const COOKIE = 'mantuba_sesi';
const MAX_JSON = 1_000_000;
const MAX_UPLOAD = 3 * 1024 * 1024;
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};
const ADMIN_CSP = "default-src 'self'; img-src 'self' data: https://*.googleusercontent.com; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function deteksiGambar(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new HttpError(413, 'Berkas/data terlalu besar.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req, MAX_JSON);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'JSON tidak sah.'); }
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const ipOf = (req) => String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

export function createApp(cfg, { log = console, fetchImpl = fetch } = {}) {
  const users = new Users(cfg.usersFile);
  const content = new Content(cfg);
  const builder = new Builder(cfg, { log });
  const loginLimit = new RateLimit(10, 15 * 60e3);

  const json = (res, status, body, headers = {}) => {
    const s = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY, ...headers });
    res.end(s);
  };
  const isSecure = (req) => (cfg.cookieSecure ?? (req.headers['x-forwarded-proto'] === 'https'));
  const setSesi = (req, token, maxAge) =>
    `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isSecure(req) ? '; Secure' : ''}`;

  async function berubah(pesan, user) {
    await gitCommit(cfg, pesan, user);
    builder.schedule();
  }

  function salinUpload(nama) {
    // Agar gambar baru langsung tampil tanpa menunggu build.
    try {
      const d = join(cfg.distDir, 'images/uploads');
      mkdirSync(d, { recursive: true });
      copyFileSync(join(cfg.uploadDir, nama), join(d, nama));
    } catch { /* build berikutnya akan menyalin */ }
  }

  async function api(req, res, path) {
    const method = req.method;
    // Endpoint tanpa sesi
    if (path === '/api/admin/config' && method === 'GET') {
      return json(res, 200, { google_client_id: cfg.googleClientId, perlu_setup: users.all().length === 0 });
    }
    const mutasi = method !== 'GET' && method !== 'HEAD';
    if (mutasi) {
      // CSRF: wajib header khusus (memicu preflight lintas-origin) + Origin harus sama.
      if (req.headers['x-mantuba'] !== '1') throw new HttpError(403, 'Permintaan ditolak.');
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Origin tidak diizinkan.');
    }
    if (path === '/api/admin/login' && method === 'POST') {
      const ip = ipOf(req);
      if (!loginLimit.hit(ip)) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
      const { email, password } = await readJson(req);
      const u = users.find(email);
      if (!u || !u.hash || !cekPassword(String(password || ''), u.hash)) throw new HttpError(401, 'Email atau kata sandi salah.');
      loginLimit.reset(ip);
      return json(res, 200, { user: publik(u) }, { 'Set-Cookie': setSesi(req, buatSesi(u, cfg.secret), 12 * 3600) });
    }
    if (path === '/api/admin/login/google' && method === 'POST') {
      if (!loginLimit.hit(ipOf(req))) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
      const { credential } = await readJson(req);
      const email = await verifikasiGoogle(String(credential || ''), cfg.googleClientId, fetchImpl);
      const u = users.find(email);
      if (!u) throw new HttpError(403, `Akun ${email} belum terdaftar sebagai admin/editor. Minta admin menambahkannya.`);
      return json(res, 200, { user: publik(u) }, { 'Set-Cookie': setSesi(req, buatSesi(u, cfg.secret), 12 * 3600) });
    }
    if (path === '/api/admin/logout' && method === 'POST') {
      return json(res, 200, { ok: true }, { 'Set-Cookie': setSesi(req, '', 0) });
    }

    const me = bacaSesi(cookies(req)[COOKIE], cfg.secret, users);
    if (!me) throw new HttpError(401, 'Silakan masuk dulu.');
    const isAdmin = me.peran === 'admin';
    const wajibAdmin = () => { if (!isAdmin) throw new HttpError(403, 'Hanya admin yang boleh melakukan ini.'); };
    const m = path.match(/^\/api\/admin\/buku\/([^/]+)$/);

    if (path === '/api/admin/me' && method === 'GET') return json(res, 200, { user: publik(me), topik: TOPIK, jenjang: JENJANG });
    if (path === '/api/admin/me/sandi' && method === 'POST') {
      const { lama, baru } = await readJson(req);
      if (me.hash && !cekPassword(String(lama || ''), me.hash)) throw new HttpError(400, 'Kata sandi lama salah.');
      const u = users.upsert({ email: me.email, password: baru });
      return json(res, 200, { user: u }, { 'Set-Cookie': setSesi(req, buatSesi(users.find(me.email), cfg.secret), 12 * 3600) });
    }

    // ——— Buku ———
    if (path === '/api/admin/buku' && method === 'GET') return json(res, 200, { buku: content.list() });
    if (path === '/api/admin/buku' && method === 'POST') {
      const id = content.create(await readJson(req), { bolehTerbit: isAdmin });
      await berubah(`konten: tambah buku "${id}"`, me);
      return json(res, 201, { id });
    }
    if (m && method === 'GET') return json(res, 200, content.get(m[1]));
    if (m && method === 'PUT') {
      content.update(m[1], await readJson(req), { bolehTerbit: isAdmin });
      await berubah(`konten: ubah buku "${m[1]}"`, me);
      return json(res, 200, { id: m[1] });
    }
    if (m && method === 'DELETE') {
      wajibAdmin();
      content.remove(m[1]);
      await berubah(`konten: hapus buku "${m[1]}"`, me);
      return json(res, 200, { ok: true });
    }
    if (path === '/api/admin/urutan' && method === 'POST') {
      const { jenjang, ids } = await readJson(req);
      content.reorder(jenjang, ids);
      await berubah(`konten: urutkan ${jenjang}`, me);
      return json(res, 200, { ok: true });
    }

    // ——— Media ———
    if (path === '/api/admin/media' && method === 'GET') {
      mkdirSync(cfg.uploadDir, { recursive: true });
      const files = readdirSync(cfg.uploadDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).map((f) => {
        const st = statSync(join(cfg.uploadDir, f));
        return { nama: f, url: `/images/uploads/${f}`, ukuran: st.size, diubah: st.mtime.toISOString() };
      }).sort((a, b) => b.diubah.localeCompare(a.diubah));
      return json(res, 200, { media: files });
    }
    if (path === '/api/admin/media' && method === 'POST') {
      const buf = await readBody(req, MAX_UPLOAD);
      const ext = deteksiGambar(buf);
      if (!ext) throw new HttpError(400, 'Hanya gambar PNG, JPG, atau WEBP.');
      const dasar = slugify(String(req.headers['x-nama-berkas'] || 'gambar').replace(/\.[a-z0-9]+$/i, '')).slice(0, 50);
      const nama = `${dasar}-${randomBytes(3).toString('hex')}.${ext}`;
      mkdirSync(cfg.uploadDir, { recursive: true });
      writeFileSync(join(cfg.uploadDir, nama), buf);
      salinUpload(nama);
      await gitCommit(cfg, `media: unggah "${nama}"`, me);
      return json(res, 201, { nama, url: `/images/uploads/${nama}`, ukuran: buf.length });
    }
    const mm = path.match(/^\/api\/admin\/media\/([\w.-]+)$/);
    if (mm && method === 'DELETE') {
      wajibAdmin();
      const p = join(cfg.uploadDir, mm[1]);
      if (!existsSync(p) || mm[1].startsWith('.')) throw new HttpError(404, 'Berkas tidak ditemukan.');
      unlinkSync(p);
      await berubah(`media: hapus "${mm[1]}"`, me);
      return json(res, 200, { ok: true });
    }

    // ——— Pengaturan & donasi ———
    if (path === '/api/admin/pengaturan' && method === 'GET') return json(res, 200, bacaSite(cfg));
    if (path === '/api/admin/pengaturan' && method === 'PUT') {
      wajibAdmin();
      const s = simpanSite(cfg, await readJson(req));
      await berubah('konten: ubah pengaturan situs', me);
      return json(res, 200, s);
    }

    // ——— Pengguna ———
    if (path === '/api/admin/pengguna' && method === 'GET') { wajibAdmin(); return json(res, 200, { pengguna: users.all().map(publik) }); }
    if (path === '/api/admin/pengguna' && method === 'POST') {
      wajibAdmin();
      const b = await readJson(req);
      const baru = !users.find(b.email);
      let sandi = b.password ? String(b.password) : null;
      if (baru && !sandi) sandi = randomBytes(9).toString('base64url');
      const u = users.upsert({ email: b.email, nama: b.nama, peran: b.peran || 'editor', password: sandi });
      return json(res, 200, { user: u, sandi_awal: baru && !b.password ? sandi : undefined });
    }
    const mu = path.match(/^\/api\/admin\/pengguna\/([^/]+)$/);
    if (mu && method === 'DELETE') {
      wajibAdmin();
      const email = decodeURIComponent(mu[1]);
      if (email === me.email) throw new HttpError(400, 'Tidak bisa menghapus akun sendiri.');
      users.remove(email);
      return json(res, 200, { ok: true });
    }

    // ——— Build ———
    if (path === '/api/admin/build' && method === 'GET') return json(res, 200, builder.status());
    if (path === '/api/admin/build' && method === 'POST') { builder.schedule(0); return json(res, 202, builder.status()); }

    throw new HttpError(404, 'Endpoint tidak ada.');
  }

  const handler = async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      if (path.startsWith('/api/admin/')) return await api(req, res, path);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SECURITY); res.end(); return; }
      if (path === '/admin') { res.writeHead(301, { Location: '/admin/' }); res.end(); return; }
      if (path.startsWith('/admin/')) {
        return serveStatic(req, res, ADMIN_DIR.replace(/\/$/, ''), {
          notFound: 'index.html', notFoundStatus: 200, prefix: '/admin',
          extraHeaders: { ...SECURITY, 'X-Frame-Options': 'DENY', 'Content-Security-Policy': ADMIN_CSP, 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' },
        });
      }
      if (path === '/healthz') return json(res, 200, { ok: true, build: builder.status().state });
      return serveStatic(req, res, cfg.distDir, { extraHeaders: SECURITY });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) log.error('[server]', e);
      if (!res.headersSent) json(res, status, { error: { message: status === 500 ? 'Terjadi kesalahan di server.' : e.message } });
      else res.end();
    }
  };
  const server = createServer(handler);
  return { server, builder, users, content };
}
