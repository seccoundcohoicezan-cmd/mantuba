# Deploy

Situs = berkas statis (`dist/`) + server Node kecil (`server/`) yang menyajikan situs, panel `/admin`, dan API admin. Butuh **Node.js ≥ 22.12** dan git. Tidak butuh database.

## Server sendiri / VPS (disarankan)

```bash
git clone <repo> mantuba && cd mantuba
npm ci
npm run build
npm run admin -- tambah email@contoh.com "Nama Admin" admin   # catat sandi awal
PORT=4330 npm start                                            # http://127.0.0.1:4330, admin di /admin/
```

Jalankan permanen dengan pm2 atau systemd, contoh pm2:

```bash
PORT=4330 SITE_URL=https://mantuba.com pm2 start server/index.mjs --name mantuba --time
pm2 save
```

Lalu pasang reverse proxy HTTPS (Caddy/Nginx) ke `127.0.0.1:4330`, atau Cloudflare Tunnel. Contoh Caddy:

```
mantuba.com {
  reverse_proxy 127.0.0.1:4330
}
```

### Variabel lingkungan

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `PORT`, `HOST` | `4330`, `127.0.0.1` | Alamat server |
| `SITE_URL` | `https://mantuba.com` | Canonical, sitemap, Open Graph |
| `GOOGLE_CLIENT_ID` | kosong | Aktifkan login Google di `/admin` |
| `MANTUBA_DATA` | `./server-data` | Akun admin, kunci sesi, sampah. **Cadangkan folder ini** |
| `SESSION_SECRET` | otomatis | Kunci tanda tangan sesi (dibuat sekali di `server-data/session-secret`) |
| `COOKIE_SECURE` | otomatis | Paksa cookie Secure (`1`) bila proxy tidak mengirim `X-Forwarded-Proto` |
| `AUTO_BUILD`, `GIT_COMMIT` | `1`, `1` | Matikan build otomatis / commit otomatis dengan `0` |

## Migrasi ke server lain

1. Di server lama: `git log` sudah berisi semua perubahan konten (commit otomatis dari panel admin). Push ke GitHub atau salin seluruh folder.
2. Salin juga `server-data/` (akun admin + kunci sesi) dan `public/images/uploads/` bila belum ikut di git.
3. Di server baru ikuti langkah di atas. Akun lama tetap berlaku.

## Hosting statis saja (Netlify/Vercel/Cloudflare Pages)

`npm run build` lalu unggah `dist/` tetap bisa untuk situs pembaca, tetapi **panel admin tidak berjalan** di hosting statis. Kelola konten di server Node, lalu deploy hasil `dist/`.

## Checklist sebelum rilis

- [ ] Daftar buku disahkan → centang di Pengaturan situs (banner "Versi pratinjau" hilang).
- [ ] Minimal 2 ringkasan final sudah diperiksa dan terbit.
- [ ] Kontak pelaporan (WhatsApp/formulir) dan email terisi.
- [ ] Donasi: isi rekening/QRIS/tautan lalu aktifkan.
- [ ] Setujui teks Mulai dari Sini, Hak cipta, dan Privasi (masih bertanda draf).
- [ ] Domain aktif dengan HTTPS; ganti sandi awal admin.
- [ ] `npm test` lulus.
