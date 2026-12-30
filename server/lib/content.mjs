// Baca/tulis buku (Markdown + frontmatter YAML) dan pengaturan situs (site.json).
import { readFileSync, writeFileSync, readdirSync, existsSync, renameSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { HttpError } from './auth.mjs';

export const JENJANG = ['AB1', 'AB2', 'AB3'];
export const KATEGORI = ['', 'wajib', 'tambahan'];
export const KESULITAN = ['dasar', 'menengah', 'lanjut'];
export const STATUS = ['segera', 'tersedia'];
export const TAHAP = ['draf', 'review'];
export const TOPIK = ['Aqidah', 'Tsaqafah', 'Sirah/Sejarah', 'Pergerakan', 'Politik', 'Keindonesiaan', 'Manajemen', 'Pengembangan Diri'];

// Urutan kunci frontmatter (sama dengan _TEMPLAT.md) agar diff rapi.
const KUNCI = [
  'judul', 'penulis', 'penerjemah', 'penerbit', 'tahun', 'jenjang', 'kategori', 'topik', 'kesulitan', 'estimasi_baca',
  'status', 'tahap', 'urutan', 'penyusun', 'editor', 'tanggal_terbit', 'rekomendasi', 'poin_penting', 'relevansi',
  'pertanyaan_refleksi', 'catatan_kritis', 'tautan_buku_asli', 'sampul', 'izin_sampul',
];
const TEKS = { judul: 200, penulis: 200, penerjemah: 200, penerbit: 200, tahun: 20, penyusun: 120, editor: 120, relevansi: 4000, catatan_kritis: 4000, tautan_buku_asli: 500, sampul: 300 };
const MAX_BODY = 200_000;

export const ID_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;

export function slugify(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'buku';
}

export function parseMd(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { data: {}, body: src };
  return { data: yaml.load(m[1]) || {}, body: m[2].replace(/^\r?\n/, '') };
}
export function stringifyMd(data, body) {
  const ordered = {};
  for (const k of KUNCI) if (k in data) ordered[k] = data[k];
  const fm = yaml.dump(ordered, { lineWidth: -1, quotingType: '"', noRefs: true });
  return `---\n${fm}---\n\n${String(body || '').trim()}\n`;
}

const str = (v) => (v == null ? '' : String(v)).trim();
const arr = (v) => (Array.isArray(v) ? v : []).map(str).filter(Boolean).slice(0, 50);

/** Normalisasi + validasi input form admin. Melempar HttpError(400) bila tidak sah. */
export function normalisasi(input, { bolehTerbit }) {
  const d = {};
  for (const [k, max] of Object.entries(TEKS)) {
    d[k] = str(input[k]);
    if (d[k].length > max) throw new HttpError(400, `Kolom "${k}" terlalu panjang (maks. ${max} karakter).`);
  }
  if (!d.judul) throw new HttpError(400, 'Judul wajib diisi.');
  const pilih = (k, opsi, def) => {
    const v = input[k] == null ? def : str(input[k]);
    if (!opsi.includes(v)) throw new HttpError(400, `Nilai "${k}" tidak sah.`);
    return v;
  };
  d.jenjang = pilih('jenjang', JENJANG, 'AB1');
  d.kategori = pilih('kategori', KATEGORI, '');
  d.kesulitan = pilih('kesulitan', KESULITAN, 'dasar');
  d.status = pilih('status', STATUS, 'segera');
  d.tahap = pilih('tahap', TAHAP, 'draf');
  d.topik = arr(input.topik).map((t) => t.slice(0, 40));
  d.poin_penting = arr(input.poin_penting).map((t) => t.slice(0, 1000));
  d.pertanyaan_refleksi = arr(input.pertanyaan_refleksi).map((t) => t.slice(0, 1000));
  d.urutan = Math.max(0, Math.min(999, parseInt(input.urutan, 10) || 0));
  d.estimasi_baca = Math.max(0, Math.min(600, parseInt(input.estimasi_baca, 10) || 0));
  d.rekomendasi = Boolean(input.rekomendasi);
  d.izin_sampul = Boolean(input.izin_sampul);
  const tgl = str(input.tanggal_terbit);
  if (tgl && !/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new HttpError(400, 'Tanggal terbit harus YYYY-MM-DD.');
  d.tanggal_terbit = tgl;
  if (d.tautan_buku_asli && !/^https?:\/\//i.test(d.tautan_buku_asli)) throw new HttpError(400, 'Tautan buku asli harus diawali http:// atau https://');
  if (d.sampul && !/^\/images\/uploads\/[\w.-]+$/.test(d.sampul)) throw new HttpError(400, 'Sampul harus berkas yang diunggah lewat menu Media.');
  const body = String(input.body ?? '').replace(/\r\n/g, '\n');
  if (body.length > MAX_BODY) throw new HttpError(400, 'Ringkasan terlalu panjang.');
  if (d.status === 'tersedia') {
    if (!bolehTerbit) throw new HttpError(403, 'Hanya admin yang boleh menerbitkan. Kirim ke Review agar diperiksa admin.');
    const kurang = [];
    if (!body.trim()) kurang.push('isi ringkasan');
    if (!d.penyusun) kurang.push('penyusun');
    if (!d.editor) kurang.push('editor/pemeriksa');
    if (kurang.length) throw new HttpError(400, `Belum bisa terbit. Lengkapi dulu: ${kurang.join(', ')}.`);
    if (!d.tanggal_terbit) d.tanggal_terbit = new Date().toISOString().slice(0, 10);
  }
  return { data: d, body };
}

export class Content {
  constructor(cfg) { this.cfg = cfg; }
  path(id) {
    if (!ID_RE.test(id)) throw new HttpError(400, 'ID buku tidak sah.');
    return join(this.cfg.contentDir, `${id}.md`);
  }
  list() {
    return readdirSync(this.cfg.contentDir)
      .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
      .map((f) => {
        const id = f.slice(0, -3);
        const p = join(this.cfg.contentDir, f);
        const { data, body } = parseMd(readFileSync(p, 'utf8'));
        return {
          id, judul: data.judul || id, penulis: data.penulis || '', jenjang: data.jenjang || 'AB1',
          urutan: Number(data.urutan ?? 99), status: data.status || 'segera', tahap: data.tahap || 'draf',
          kategori: data.kategori || '', rekomendasi: Boolean(data.rekomendasi), ada_ringkasan: Boolean(String(body).trim()),
          kata: String(body).split(/\s+/).filter(Boolean).length, diubah: statSync(p).mtime.toISOString(),
        };
      })
      .sort((a, b) => a.jenjang.localeCompare(b.jenjang) || a.urutan - b.urutan || a.judul.localeCompare(b.judul, 'id'));
  }
  get(id) {
    const p = this.path(id);
    if (!existsSync(p)) throw new HttpError(404, 'Buku tidak ditemukan.');
    const { data, body } = parseMd(readFileSync(p, 'utf8'));
    return { id, data: { ...data, tanggal_terbit: data.tanggal_terbit instanceof Date ? data.tanggal_terbit.toISOString().slice(0, 10) : str(data.tanggal_terbit) }, body };
  }
  write(id, data, body) {
    const p = this.path(id);
    const tmp = `${p}.tmp`;
    writeFileSync(tmp, stringifyMd(data, body));
    renameSync(tmp, p);
  }
  create(input, opts) {
    const { data, body } = normalisasi(input, opts);
    let id = slugify(data.judul);
    for (let i = 2; existsSync(this.path(id)); i++) id = `${slugify(data.judul).slice(0, 76)}-${i}`;
    this.write(id, data, body);
    return id;
  }
  update(id, input, opts) {
    const lama = this.get(id);
    // Editor tidak boleh menurunkan/mengubah buku yang sudah terbit tanpa admin.
    if (!opts.bolehTerbit && lama.data.status === 'tersedia') throw new HttpError(403, 'Buku ini sudah terbit. Hanya admin yang boleh mengubahnya.');
    const { data, body } = normalisasi(input, opts);
    this.write(id, data, body);
  }
  remove(id) {
    const p = this.path(id);
    if (!existsSync(p)) throw new HttpError(404, 'Buku tidak ditemukan.');
    mkdirSync(this.cfg.trashDir, { recursive: true });
    renameSync(p, join(this.cfg.trashDir, `${id}.${Date.now()}.md`));
  }
  reorder(jenjang, ids) {
    if (!JENJANG.includes(jenjang) || !Array.isArray(ids)) throw new HttpError(400, 'Data urutan tidak sah.');
    ids.forEach((id, i) => {
      const b = this.get(id);
      if (b.data.jenjang !== jenjang) return;
      this.write(id, { ...b.data, urutan: i + 1 }, b.body);
    });
  }
}

// ——— Pengaturan situs ———
const SITE_TEKS = { nama: 60, domain: 120, tagline: 160, deskripsi: 400, catatan_daftar: 600, lapor_whatsapp: 30, lapor_formulir: 500, email_kontak: 200, instagram: 60 };

export function bacaSite(cfg) { return JSON.parse(readFileSync(cfg.siteFile, 'utf8')); }

export function simpanSite(cfg, input) {
  const lama = bacaSite(cfg);
  const s = { ...lama };
  for (const [k, max] of Object.entries(SITE_TEKS)) {
    if (k in input) {
      s[k] = str(input[k]);
      if (s[k].length > max) throw new HttpError(400, `Kolom "${k}" terlalu panjang.`);
    }
  }
  if ('daftar_disahkan' in input) s.daftar_disahkan = Boolean(input.daftar_disahkan);
  if (s.lapor_formulir && !/^https?:\/\//i.test(s.lapor_formulir)) throw new HttpError(400, 'Tautan formulir harus diawali https://');
  if (s.email_kontak && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email_kontak)) throw new HttpError(400, 'Email kontak tidak valid.');
  if (input.donasi) s.donasi = normalisasiDonasi(input.donasi);
  const tmp = cfg.siteFile + '.tmp';
  writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n');
  renameSync(tmp, cfg.siteFile);
  return s;
}

function normalisasiDonasi(d) {
  const o = {
    aktif: Boolean(d.aktif),
    judul: str(d.judul).slice(0, 120) || 'Dukung Mantuba tetap gratis',
    pesan: str(d.pesan).slice(0, 500),
    tombol: str(d.tombol).slice(0, 40) || 'Donasi sekarang',
    rekening: (Array.isArray(d.rekening) ? d.rekening : []).slice(0, 6).map((r) => ({
      bank: str(r?.bank).slice(0, 60), nomor: str(r?.nomor).slice(0, 40), atas_nama: str(r?.atas_nama).slice(0, 80),
    })).filter((r) => r.nomor),
    qris: str(d.qris),
    tautan: str(d.tautan).slice(0, 500),
    label_tautan: str(d.label_tautan).slice(0, 60) || 'Donasi online',
    konfirmasi_whatsapp: str(d.konfirmasi_whatsapp).replace(/[^0-9]/g, '').slice(0, 20),
    muncul_setelah_detik: Math.max(0, Math.min(600, parseInt(d.muncul_setelah_detik, 10) || 0)),
    jeda_hari: Math.max(0, Math.min(90, parseInt(d.jeda_hari, 10) || 0)),
  };
  if (o.qris && !/^\/images\/uploads\/[\w.-]+$/.test(o.qris)) throw new HttpError(400, 'Gambar QRIS harus diunggah lewat menu Media.');
  if (o.tautan && !/^https:\/\//i.test(o.tautan)) throw new HttpError(400, 'Tautan donasi harus diawali https://');
  if (o.aktif && !o.rekening.length && !o.qris && !o.tautan) throw new HttpError(400, 'Isi minimal satu cara donasi (rekening, QRIS, atau tautan) sebelum mengaktifkan popup.');
  return o;
}
