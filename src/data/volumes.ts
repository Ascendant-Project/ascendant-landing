/**
 * Daftar isi novel: Arc & Phase.
 *
 * Isi tiap phase ditulis di file Markdown:
 *     src/content/bab/<slug arc>/<slug phase>.md
 *   contoh: src/content/bab/arc-2/phase-1.md  →  dibaca di /baca/arc-2/phase-1
 * Phase yang filenya belum ada otomatis tampil "segera hadir".
 *
 *   - `no`    : nomor phase
 *   - `title` : boleh dikosongkan ('') kalau judulnya belum ada
 *   - `slug`  : nama file (tanpa .md) sekaligus alamat halaman
 */
export interface Chapter {
  slug: string;
  no?: number | string;
  label?: 'prologue' | 'epilogue';
  title: string;
  /** true = file sudah ada tapi belum diterbitkan (tampil "segera hadir"). Diatur lewat Ascendant Writer. */
  draft?: boolean;
}

export interface Volume {
  slug: string; // nama folder di src/content/bab/
  numeral: string; // angka Romawi yang tampil: I, II, III…
  title: string;
  chapters: Chapter[];
}

import data from "./volumes.json";

/** Data ada di volumes.json (diedit oleh Ascendant Writer atau manual). */
export const VOLUMES: Volume[] = data as Volume[];
