# Mantuba.com

**Mendekatkan Buku, Membuka Pengetahuan.** Ringkasan buku Manhaj Tugas Baca (Mantuba) KAMMI, gratis untuk kader dan umum.

Situs statis (Astro 6) + server Node kecil untuk panel admin. Isi setiap buku ada di satu berkas Markdown di `src/content/buku/`. Pembaca tidak perlu login. Admin mengisi dan menyunting konten di `/admin`; situs dibangun ulang otomatis setiap kali disimpan.

## Halaman

| URL | Isi |
|---|---|
| `/` | Beranda: logo, tagline, pengantar, jenjang AB1–AB3 dengan progres, rekomendasi, "lanjutkan membaca" |
| `/mulai/` | Cara memakai situs dan urutan baca |
| `/kurikulum/`, `/kurikulum/ab1/` … `/ab3/` | Urutan buku per jenjang, status **Tersedia** / **Segera** |
| `/katalog/` | Pencarian + filter jenjang, wajib/tambahan, topik, hanya tersedia (filter tersimpan di URL) |
| `/buku/<slug>/` | Identitas, ringkasan, poin penting, relevansi, refleksi, penyusun & editor, ajakan baca buku asli, lapor kesalahan, tandai dibaca |
| `/tentang/` | Misi, hak cipta & jalur keberatan, privasi, kontak |
| `/ruang-aktivis/` | Halaman "segera hadir" |
| `/admin/` | Panel admin: buku & ringkasan, review, urutan, media, donasi, pengaturan, pengguna (lihat [docs/ADMIN.md](docs/ADMIN.md)) |

Fitur lain: popup donasi dari bawah layar + blok donasi di halaman buku (diatur di admin), palet hijau zamrud + amber, mode terang/gelap, mobile-first, tanpa webfont (hemat kuota), PWA (bisa dipasang di HP, cache offline dasar), penanda "sudah dibaca" di perangkat (localStorage), sitemap, robots, Open Graph, sampul tipografi otomatis.

## Menjalankan

Butuh Node.js ≥ 22.12.

```bash
npm install
npm run dev        # pratinjau tampilan: http://localhost:4321
npm run build      # hasil di dist/
npm run admin -- tambah email@contoh.com "Nama" admin   # buat akun admin
npm start          # situs + admin: http://127.0.0.1:4330 dan /admin/
npm test           # build + cek tautan + tes server admin
```

## Menambah / menerbitkan ringkasan

1. Lewat `/admin` → **Buku & Ringkasan** (editor: Kirim ke review; admin: Terbitkan), atau salin `src/content/buku/_TEMPLAT.md`.
2. Isi ringkasan, poin penting, relevansi, pertanyaan refleksi, penyusun, editor.
3. Ubah `status` menjadi `tersedia`. Buku hanya tampil sebagai ringkasan bila status `tersedia` **dan** isi ringkasan tidak kosong; selain itu tampil "Segera".

> Aturan konten: ringkasan hanya ditulis dan diperiksa manusia dari buku aslinya. Tidak ada unggahan PDF buku. Sampul asli hanya bila `izin_sampul: true`.

## Pengaturan

`src/data/site.json` (atau `/admin` → Pengaturan situs & Donasi): nomor WhatsApp / formulir pelaporan, email, Instagram, `daftar_disahkan`, dan `donasi` (popup hanya tampil bila aktif dan minimal satu cara donasi diisi). Selama `daftar_disahkan` = `false`, banner "Versi pratinjau" tampil di atas situs.

## Deploy

Lihat [docs/DEPLOY.md](docs/DEPLOY.md). Ringkasnya: server/VPS dengan Node 22, `npm ci && npm run build && npm start` di balik proxy HTTPS. Panduan migrasi antar-server juga ada di sana.

Dokumen lain: [docs/DECISIONS.md](docs/DECISIONS.md).
