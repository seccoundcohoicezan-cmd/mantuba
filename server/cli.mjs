#!/usr/bin/env node
// Kelola akun admin dari terminal server.
//   npm run admin -- tambah <email> "<nama>" [admin|editor] [sandi]   (sandi acak bila kosong)
//   npm run admin -- sandi <email> [sandi-baru]
//   npm run admin -- hapus <email>
//   npm run admin -- daftar
import { randomBytes } from 'node:crypto';
import { loadConfig } from './lib/config.mjs';
import { Users } from './lib/auth.mjs';

const [cmd, email, a, b, c] = process.argv.slice(2);
const users = new Users(loadConfig().usersFile);
try {
  if (cmd === 'tambah') {
    const sandi = c || randomBytes(9).toString('base64url');
    const u = users.upsert({ email, nama: a || '', peran: b || 'admin', password: sandi });
    console.log(`Akun ${u.email} (${u.peran}) siap.${c ? '' : `\nKata sandi awal: ${sandi}\nSegera ganti lewat menu Akun di /admin.`}`);
  } else if (cmd === 'sandi') {
    const sandi = a || randomBytes(9).toString('base64url');
    if (!users.find(email)) throw new Error('Akun tidak ditemukan.');
    users.upsert({ email, password: sandi });
    console.log(`Kata sandi ${email} diganti.${a ? '' : ` Sandi baru: ${sandi}`}`);
  } else if (cmd === 'hapus') {
    users.remove(email); console.log(`Akun ${email} dihapus.`);
  } else if (cmd === 'daftar') {
    for (const u of users.all()) console.log(`${u.peran.padEnd(7)} ${u.email}  ${u.nama || ''}`);
  } else {
    console.log('Perintah: tambah | sandi | hapus | daftar'); process.exit(1);
  }
} catch (e) { console.error('Gagal:', e.message); process.exit(1); }
