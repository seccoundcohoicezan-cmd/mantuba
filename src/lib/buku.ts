import { getCollection, type CollectionEntry } from 'astro:content';
import site from '../data/site.json';

export type Buku = CollectionEntry<'buku'>;
export type Jenjang = 'AB1' | 'AB2' | 'AB3';

export const JENJANG: Record<Jenjang, { nama: string; tingkat: string; ringkas: string }> = {
  AB1: {
    nama: 'Mantuba AB1',
    tingkat: 'Tingkat Dasar',
    ringkas: 'Pengenalan, pembentukan karakter dasar, dan fondasi nilai-nilai aktivis.',
  },
  AB2: {
    nama: 'Mantuba AB2',
    tingkat: 'Tingkat Menengah',
    ringkas: 'Pendalaman wawasan, manajemen organisasi, dan strategi dakwah lapangan.',
  },
  AB3: {
    nama: 'Mantuba AB3',
    tingkat: 'Tingkat Lanjut',
    ringkas: 'Kepemimpinan strategis, analisis sosial, dan pemecahan masalah kompleks.',
  },
};

export const KATEGORI_LABEL = { wajib: 'Wajib', tambahan: 'Tambahan', '': 'Belum ditetapkan' } as const;
export const KESULITAN_LABEL = { dasar: 'Dasar', menengah: 'Menengah', lanjut: 'Lanjut' } as const;

/** Buku dianggap tersedia hanya bila statusnya "tersedia" DAN isi ringkasannya ada. */
export function tersedia(b: Buku): boolean {
  return b.data.status === 'tersedia' && (b.body ?? '').trim().length > 0;
}

export async function semuaBuku(): Promise<Buku[]> {
  const list = await getCollection('buku');
  const order: Record<Jenjang, number> = { AB1: 1, AB2: 2, AB3: 3 };
  return list.sort(
    (a, b) =>
      order[a.data.jenjang] - order[b.data.jenjang] ||
      a.data.urutan - b.data.urutan ||
      a.data.judul.localeCompare(b.data.judul, 'id'),
  );
}

export async function bukuPerJenjang(j: Jenjang): Promise<Buku[]> {
  return (await semuaBuku()).filter((b) => b.data.jenjang === j);
}

export function urlBuku(b: Buku): string {
  return `/buku/${b.id}/`;
}

export function semuaTopik(list: Buku[]): string[] {
  return [...new Set(list.flatMap((b) => b.data.topik))].sort((a, b) => a.localeCompare(b, 'id'));
}

/** Variasi sampul tipografi yang stabil per judul (0..5). */
export function variasiSampul(judul: string): number {
  let h = 0;
  for (const c of judul) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

export function tautanLapor(judul?: string, url?: string): string | null {
  const pesan = judul
    ? `Assalamu'alaikum, saya ingin melaporkan kesalahan pada ringkasan "${judul}"${url ? ` (${url})` : ''}:\n\n`
    : `Assalamu'alaikum, saya ingin menyampaikan laporan untuk Mantuba:\n\n`;
  if (site.lapor_formulir) return site.lapor_formulir;
  if (site.lapor_whatsapp) {
    const nomor = site.lapor_whatsapp.replace(/[^0-9]/g, '');
    return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
  }
  if (site.email_kontak) {
    return `mailto:${site.email_kontak}?subject=${encodeURIComponent('Laporan Mantuba' + (judul ? `: ${judul}` : ''))}&body=${encodeURIComponent(pesan)}`;
  }
  return null;
}

export function formatTanggal(d?: Date | null): string {
  if (!d) return '';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

export interface Rekening { bank: string; nomor: string; atas_nama: string }
export interface Donasi {
  aktif: boolean; judul: string; pesan: string; tombol: string;
  rekening: Rekening[]; qris: string; tautan: string; label_tautan: string;
  konfirmasi_whatsapp: string; muncul_setelah_detik: number; jeda_hari: number;
}

/** Pengaturan donasi; null bila nonaktif atau belum ada satu pun cara donasi yang diisi. */
export function donasi(): Donasi | null {
  const raw = (site as { donasi?: Partial<Donasi> }).donasi ?? {};
  const d: Donasi = {
    aktif: Boolean(raw.aktif),
    judul: raw.judul || 'Dukung Mantuba tetap gratis',
    pesan: raw.pesan || '',
    tombol: raw.tombol || 'Donasi sekarang',
    rekening: (raw.rekening ?? []).filter((r) => r && r.nomor),
    qris: raw.qris || '',
    tautan: raw.tautan || '',
    label_tautan: raw.label_tautan || 'Donasi online',
    konfirmasi_whatsapp: (raw.konfirmasi_whatsapp || '').replace(/[^0-9]/g, ''),
    muncul_setelah_detik: Number(raw.muncul_setelah_detik ?? 25),
    jeda_hari: Number(raw.jeda_hari ?? 3),
  };
  if (!d.aktif || (!d.rekening.length && !d.qris && !d.tautan)) return null;
  return d;
}
