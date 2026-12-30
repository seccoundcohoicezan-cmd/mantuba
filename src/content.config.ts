import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const teksOpsional = z.string().nullish().transform((v) => (v ?? '').trim());

const buku = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/buku' }),
  schema: z.object({
    judul: z.string().min(1),
    penulis: teksOpsional,
    penerjemah: teksOpsional,
    penerbit: teksOpsional,
    tahun: z.union([z.string(), z.number()]).nullish().transform((v) => (v == null ? '' : String(v).trim())),
    jenjang: z.enum(['AB1', 'AB2', 'AB3']),
    // "" = belum ditetapkan oleh pengesah daftar
    kategori: z.enum(['wajib', 'tambahan', '']).nullish().transform((v) => v ?? ''),
    topik: z.array(z.string()).nullish().transform((v) => v ?? []),
    kesulitan: z.enum(['dasar', 'menengah', 'lanjut']).default('dasar'),
    estimasi_baca: z.coerce.number().int().min(0).nullish().transform((v) => v ?? 0),
    status: z.enum(['tersedia', 'segera']).default('segera'),
    // Tahap redaksi di panel admin (draf → review). Tidak tampil ke pembaca.
    tahap: z.enum(['draf', 'review']).default('draf'),
    urutan: z.coerce.number().int().min(0).default(99),
    penyusun: teksOpsional,
    editor: teksOpsional,
    tanggal_terbit: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.date().nullable()).optional(),
    rekomendasi: z.boolean().nullish().transform((v) => v ?? false),
    poin_penting: z.array(z.string()).nullish().transform((v) => v ?? []),
    relevansi: teksOpsional,
    pertanyaan_refleksi: z.array(z.string()).nullish().transform((v) => v ?? []),
    catatan_kritis: teksOpsional,
    tautan_buku_asli: teksOpsional,
    // Sampul asli hanya dipakai bila izin_sampul = true; selain itu sampul tipografi.
    sampul: teksOpsional,
    izin_sampul: z.boolean().nullish().transform((v) => v ?? false),
  }),
});

export const collections = { buku };
