// Uji server admin Mantuba di salinan proyek sementara (tidak menyentuh konten asli).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, symlinkSync, readFileSync, existsSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../lib/config.mjs';
import { createApp } from '../app.mjs';
import { parseMd } from '../lib/content.mjs';

const REPO = new URL('../..', import.meta.url).pathname;
let root, app, base, cfg;
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

before(async () => {
  root = mkdtempSync(join(tmpdir(), 'mantuba-test-'));
  for (const p of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) cpSync(join(REPO, p), join(root, p), { recursive: true });
  symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'));
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist/index.html'), '<h1>lama</h1>');
  writeFileSync(join(root, 'dist/404.html'), 'hilang');
  cfg = loadConfig({ MANTUBA_ROOT: root, AUTO_BUILD: '0', GIT_COMMIT: '0' });
  app = createApp(cfg, { log: { info() {}, error() {} } });
  app.users.upsert({ email: 'admin@contoh.id', nama: 'Admin', peran: 'admin', password: 'rahasia-admin-1' });
  app.users.upsert({ email: 'editor@contoh.id', nama: 'Editor', peran: 'editor', password: 'rahasia-editor-1' });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => { app.server.close(); rmSync(root, { recursive: true, force: true }); });

async function login(email, password) {
  const r = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'X-Mantuba': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}
const call = (cookie, path, { method = 'GET', body, headers = {} } = {}) => fetch(`${base}/api/admin${path}`, {
  method, headers: { 'X-Mantuba': '1', Cookie: cookie, ...(body && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...headers },
  body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined,
});

test('API butuh login; login salah ditolak; cookie httpOnly', async () => {
  assert.equal((await fetch(`${base}/api/admin/buku`)).status, 401);
  const bad = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'X-Mantuba': '1' }, body: JSON.stringify({ email: 'admin@contoh.id', password: 'salah' }) });
  assert.equal(bad.status, 401);
  const r = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'X-Mantuba': '1' }, body: JSON.stringify({ email: 'admin@contoh.id', password: 'rahasia-admin-1' }) });
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const body = await r.json();
  assert.equal(body.user.hash, undefined, 'hash sandi tidak boleh bocor');
});

test('mutasi tanpa header X-Mantuba atau dari origin lain ditolak (CSRF)', async () => {
  const c = await login('admin@contoh.id', 'rahasia-admin-1');
  const r1 = await fetch(`${base}/api/admin/buku`, { method: 'POST', headers: { Cookie: c }, body: '{}' });
  assert.equal(r1.status, 403);
  const r2 = await call(c, '/buku', { method: 'POST', body: { judul: 'x' }, headers: { Origin: 'https://jahat.example' } });
  assert.equal(r2.status, 403);
});

test('editor menulis & kirim review, tidak bisa terbit; admin bisa terbit', async () => {
  const ed = await login('editor@contoh.id', 'rahasia-editor-1');
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  const r = await call(ed, '/buku', { method: 'POST', body: { judul: 'Uji Coba Buku', jenjang: 'AB2', body: '## Bagian 1\n\nIsi.', tahap: 'review', poin_penting: ['A', '', 'B'] } });
  assert.equal(r.status, 201);
  const { id } = await r.json();
  assert.equal(id, 'uji-coba-buku');
  const file = parseMd(readFileSync(join(cfg.contentDir, `${id}.md`), 'utf8'));
  assert.equal(file.data.tahap, 'review');
  assert.deepEqual(file.data.poin_penting, ['A', 'B']);

  const terbitEd = await call(ed, `/buku/${id}`, { method: 'PUT', body: { judul: 'Uji Coba Buku', jenjang: 'AB2', body: 'x', status: 'tersedia' } });
  assert.equal(terbitEd.status, 403);
  const kurang = await call(ad, `/buku/${id}`, { method: 'PUT', body: { judul: 'Uji Coba Buku', jenjang: 'AB2', body: 'x', status: 'tersedia' } });
  assert.equal(kurang.status, 400, 'terbit tanpa penyusun/editor ditolak');
  const ok = await call(ad, `/buku/${id}`, { method: 'PUT', body: { judul: 'Uji Coba Buku', jenjang: 'AB2', body: '## A\n\nIsi.', status: 'tersedia', penyusun: 'P', editor: 'E' } });
  assert.equal(ok.status, 200);
  const g = await (await call(ad, `/buku/${id}`)).json();
  assert.equal(g.data.status, 'tersedia');
  assert.match(g.data.tanggal_terbit, /^\d{4}-\d{2}-\d{2}$/);
  const edUbah = await call(ed, `/buku/${id}`, { method: 'PUT', body: { judul: 'Ubah', jenjang: 'AB2' } });
  assert.equal(edUbah.status, 403, 'editor tidak boleh mengubah buku terbit');
  assert.equal((await call(ed, `/buku/${id}`, { method: 'DELETE' })).status, 403);
  assert.equal((await call(ad, `/buku/${id}`, { method: 'DELETE' })).status, 200);
  assert.ok(!existsSync(join(cfg.contentDir, `${id}.md`)));
});

test('validasi input & ID buku tidak bisa keluar folder', async () => {
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  assert.equal((await call(ad, '/buku', { method: 'POST', body: { judul: '' } })).status, 400);
  assert.equal((await call(ad, '/buku', { method: 'POST', body: { judul: 'X', jenjang: 'AB9' } })).status, 400);
  assert.equal((await call(ad, '/buku', { method: 'POST', body: { judul: 'X', tautan_buku_asli: 'javascript:alert(1)' } })).status, 400);
  assert.equal((await call(ad, '/buku/..%2F..%2Fpackage')).status, 400);
});

test('unggah gambar: hanya PNG/JPG/WEBP asli, langsung tersaji', async () => {
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  const bad = await call(ad, '/media', { method: 'POST', body: Buffer.from('<svg onload=alert(1)>'), headers: { 'Content-Type': 'image/png' } });
  assert.equal(bad.status, 400);
  const r = await call(ad, '/media', { method: 'POST', body: PNG, headers: { 'Content-Type': 'image/png', 'X-Nama-Berkas': 'Sampul Buku.png' } });
  assert.equal(r.status, 201);
  const { url } = await r.json();
  assert.match(url, /^\/images\/uploads\/sampul-buku-[0-9a-f]{6}\.png$/);
  const img = await fetch(base + url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
});

test('pengaturan donasi: hanya admin, wajib ada cara donasi saat aktif', async () => {
  const ed = await login('editor@contoh.id', 'rahasia-editor-1');
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  assert.equal((await call(ed, '/pengaturan', { method: 'PUT', body: { donasi: { aktif: false } } })).status, 403);
  assert.equal((await call(ad, '/pengaturan', { method: 'PUT', body: { donasi: { aktif: true } } })).status, 400);
  const ok = await call(ad, '/pengaturan', { method: 'PUT', body: { donasi: { aktif: true, rekening: [{ bank: 'BSI', nomor: '7000 1234 56', atas_nama: 'Uji' }], muncul_setelah_detik: 10 } } });
  assert.equal(ok.status, 200);
  const site = JSON.parse(readFileSync(cfg.siteFile, 'utf8'));
  assert.equal(site.donasi.aktif, true);
  assert.equal(site.donasi.rekening[0].bank, 'BSI');
  assert.equal(site.nama, 'Mantuba', 'kolom lain tidak hilang');
});

test('ganti sandi membatalkan sesi lama', async () => {
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  const r = await call(ad, '/pengguna', { method: 'POST', body: { email: 'baru@contoh.id', nama: 'Baru', peran: 'editor' } });
  const { sandi_awal } = await r.json();
  assert.ok(sandi_awal.length >= 8);
  const c = await login('baru@contoh.id', sandi_awal);
  assert.equal((await call(c, '/me')).status, 200);
  await call(ad, '/pengguna', { method: 'POST', body: { email: 'baru@contoh.id', password: 'sandi-lain-123' } });
  assert.equal((await call(c, '/me')).status, 401);
});

test('situs statis: kompresi, cache, 404, tanpa path traversal', async () => {
  const r = await fetch(`${base}/`, { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(`${base}/tidak-ada/`)).status, 404);
  assert.equal((await fetch(`${base}/..%2f..%2fpackage.json`)).status, 404);
  const adm = await fetch(`${base}/admin/`);
  assert.match(adm.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('build: buku terbit muncul di situs setelah dibangun ulang', { timeout: 120000 }, async () => {
  const ad = await login('admin@contoh.id', 'rahasia-admin-1');
  const r = await call(ad, '/buku', { method: 'POST', body: { judul: 'Buku Build Uji', jenjang: 'AB1', body: '## Pokok\n\nRingkasan uji build.', status: 'tersedia', penyusun: 'P', editor: 'E' } });
  const { id } = await r.json();
  const hasil = await app.builder.run();
  assert.equal(hasil.ok, true, hasil.output);
  const html = await (await fetch(`${base}/buku/${id}/`)).text();
  assert.match(html, /Ringkasan uji build/);
  assert.match(html, /id="donasi"/, 'jendela donasi ikut dirender karena donasi aktif');
  assert.match(html, /block-donate/);
});
