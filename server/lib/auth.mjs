// Akun admin (berkas JSON, hash scrypt) dan sesi (cookie bertanda tangan HMAC, httpOnly).
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';

export const PERAN = ['admin', 'editor'];
const SESI_JAM = 12;

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}
export function cekPassword(pw, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const h = scryptSync(pw, Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(hash, 'hex');
  return want.length === h.length && timingSafeEqual(want, h);
}

export class Users {
  constructor(file) { this.file = file; }
  all() {
    if (!existsSync(this.file)) return [];
    try { return JSON.parse(readFileSync(this.file, 'utf8')); } catch { return []; }
  }
  save(list) {
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(list, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
  find(email) {
    const e = String(email || '').trim().toLowerCase();
    return this.all().find((u) => u.email === e) || null;
  }
  upsert({ email, nama, peran, password }) {
    const e = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, 'Email tidak valid.');
    if (peran && !PERAN.includes(peran)) throw new HttpError(400, 'Peran tidak dikenal.');
    if (password != null && String(password).length < 8) throw new HttpError(400, 'Kata sandi minimal 8 karakter.');
    const list = this.all();
    let u = list.find((x) => x.email === e);
    if (!u) { u = { email: e, nama: '', peran: 'editor', ver: 1, dibuat: new Date().toISOString() }; list.push(u); }
    if (nama != null) u.nama = String(nama).trim().slice(0, 80);
    if (peran) u.peran = peran;
    if (password != null) { u.hash = hashPassword(String(password)); u.ver = (u.ver || 0) + 1; }
    this.save(list);
    return publik(u);
  }
  remove(email) {
    const e = String(email || '').toLowerCase();
    const list = this.all();
    const next = list.filter((u) => u.email !== e);
    if (next.length === list.length) throw new HttpError(404, 'Pengguna tidak ditemukan.');
    if (!next.some((u) => u.peran === 'admin')) throw new HttpError(400, 'Minimal harus ada satu admin.');
    this.save(next);
  }
}
export const publik = (u) => ({ email: u.email, nama: u.nama || '', peran: u.peran, punya_sandi: Boolean(u.hash) });

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function buatSesi(user, secret) {
  const exp = Date.now() + SESI_JAM * 3600e3;
  const payload = Buffer.from(JSON.stringify({ e: user.email, v: user.ver || 1, x: exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
export function bacaSesi(token, secret, users) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const want = createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let p;
  try { p = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
  if (!p || p.x < Date.now()) return null;
  const u = users.find(p.e);
  if (!u || (u.ver || 1) !== p.v) return null; // ganti sandi / hapus akun = sesi lama tidak berlaku
  return u;
}

/** Batas percobaan login per IP: 10 kali per 15 menit. */
export class RateLimit {
  constructor(max = 10, windowMs = 15 * 60e3) { this.max = max; this.win = windowMs; this.m = new Map(); }
  hit(key) {
    const now = Date.now();
    const a = (this.m.get(key) || []).filter((t) => now - t < this.win);
    a.push(now);
    this.m.set(key, a);
    return a.length <= this.max;
  }
  reset(key) { this.m.delete(key); }
}

/** Verifikasi ID token Google Sign-In lewat endpoint tokeninfo resmi Google. */
export async function verifikasiGoogle(credential, clientId, fetchImpl = fetch) {
  if (!clientId) throw new HttpError(400, 'Login Google belum diaktifkan (GOOGLE_CLIENT_ID kosong).');
  const r = await fetchImpl(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!r.ok) throw new HttpError(401, 'Token Google tidak valid.');
  const t = await r.json();
  if (t.aud !== clientId) throw new HttpError(401, 'Token Google bukan untuk situs ini.');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(t.iss)) throw new HttpError(401, 'Penerbit token tidak dikenal.');
  if (String(t.email_verified) !== 'true') throw new HttpError(401, 'Email Google belum terverifikasi.');
  if (Number(t.exp) * 1000 < Date.now()) throw new HttpError(401, 'Token Google kedaluwarsa.');
  return String(t.email).toLowerCase();
}
