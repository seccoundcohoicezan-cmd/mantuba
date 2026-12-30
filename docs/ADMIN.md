# Panel admin (`/admin`)

Panel admin berjalan di server Node milik Mantuba (`server/`), bukan lagi Decap CMS/Netlify. Admin menyunting buku, ringkasan, media, donasi, dan pengaturan lewat formulir. Setiap kali disimpan, server membangun ulang situs statis (±5–10 detik) dan mencatat perubahan sebagai commit git lokal. Pembaca tetap tidak perlu login.

## Menu

| Menu | Isi |
|---|---|
| Dasbor | Jumlah judul/terbit/review/draf, progres per jenjang, checklist siap rilis, yang terakhir diubah |
| Buku & Ringkasan | Cari dan saring (jenjang, status, sudah/belum ada isi), tambah buku, buka editor |
| Menunggu review | Ringkasan yang dikirim editor dan menunggu diperiksa admin |
| Urutan kurikulum | Atur urutan baca per jenjang (tombol ↑ ↓) |
| Media & sampul | Unggah gambar (PNG/JPG/WEBP, maks. 3 MB), salin URL, hapus |
| Donasi | Aktifkan popup donasi, rekening, QRIS, tautan donasi online, WhatsApp konfirmasi, jeda tampil (admin) |
| Pengaturan situs | Identitas, banner pratinjau, kontak pelaporan, bangun ulang & log (admin) |
| Pengguna | Tambah/hapus admin & editor, reset sandi (admin) |
| Akun saya | Ganti kata sandi |

## Editor buku

Enam bagian: identitas, posisi di kurikulum (jenjang, wajib/tambahan, urutan, topik, rekomendasi beranda), ringkasan (Markdown dengan tombol format, pratinjau, hitung kata dan estimasi baca), pendalaman (poin penting, relevansi, pertanyaan refleksi, catatan kritis), sampul & tautan, redaksi (penyusun, editor, tanggal terbit).

Tulisan ringkasan disimpan otomatis di perangkat. Bila koneksi putus atau tab tertutup sebelum disimpan, editor menawarkan pemulihan.

## Alur draf → review → terbit

| Peran | Boleh |
|---|---|
| Editor | Menulis, **Simpan draf**, **Kirim ke review**. Tidak bisa menerbitkan atau mengubah buku yang sudah terbit |
| Admin | Semua: **Terbitkan**, **Tarik dari terbit**, hapus, media, donasi, pengaturan, pengguna |

Buku baru tampil sebagai ringkasan bila sudah terbit **dan** isi ringkasan, penyusun, serta editor terisi. Server menolak terbit bila ada yang kosong. Selain itu buku tampil "Segera".

## Login

- **Email + kata sandi.** Akun dibuat admin di menu Pengguna, atau lewat terminal server:
  `npm run admin -- tambah email@contoh.com "Nama" admin` (sandi acak ditampilkan sekali). Perintah lain: `sandi`, `hapus`, `daftar`.
- **Google (opsional).** Buat OAuth Client ID tipe *Web application* di Google Cloud Console, isi *Authorized JavaScript origins* dengan domain situs, lalu jalankan server dengan `GOOGLE_CLIENT_ID=<id>`. Tombol "Sign in with Google" muncul di halaman login. Hanya email yang sudah terdaftar di menu Pengguna yang bisa masuk.

Keamanan: sandi di-hash scrypt; sesi berupa cookie httpOnly + SameSite=Strict (12 jam) yang batal otomatis bila sandi diganti; percobaan login dibatasi 10 kali per 15 menit per IP; permintaan ubah data wajib header khusus dan origin yang sama (anti-CSRF); unggahan diperiksa isi berkasnya (bukan hanya ekstensi).

## Buku yang dihapus

Dipindah ke `server-data/sampah/`, bukan dihapus permanen. Pulihkan dengan memindahkan berkasnya kembali ke `src/content/buku/` (hapus akhiran angka) lalu tekan **Bangun ulang sekarang**.
