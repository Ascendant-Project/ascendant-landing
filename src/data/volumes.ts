/**
 * Daftar isi novel: volume & bab.
 * TODO: ganti judul dengan yang asli.
 *
 * Isi tiap bab ditulis di file Markdown:
 *     src/content/bab/<slug volume>/<slug bab>.md
 *   contoh: src/content/bab/v1/bab-1.md  →  dibaca di /baca/v1/bab-1
 * Bab yang filenya belum ada otomatis tampil "segera hadir".
 *
 *   - `no`    : nomor bab (kosongkan untuk Prolog / Epilog, lalu isi `label`)
 *   - `slug`  : nama file (tanpa .md) sekaligus alamat halaman
 */
export interface Chapter {
  slug: string;
  no?: number;
  label?: 'prologue' | 'epilogue';
  title: string;
}

export interface Volume {
  slug: string; // nama folder di src/content/bab/
  numeral: string; // angka Romawi yang tampil: I, II, III…
  title: string;
  chapters: Chapter[];
}

export const VOLUMES: Volume[] = [
  {
    slug: 'v1',
    numeral: 'I',
    title: 'Sang Idealis',
    chapters: [
      { slug: 'prolog', label: 'prologue', title: 'Gerhana' },
      { slug: 'bab-1', no: 1, title: 'Abu di Ardikati' },
      { slug: 'bab-2', no: 2, title: 'Lima Raja' },
      { slug: 'bab-3', no: 3, title: 'Papan yang Retak' },
      { slug: 'bab-4', no: 4, title: 'Sumpah Pertama' },
      { slug: 'bab-5', no: 5, title: 'Harga Sebuah Cita-cita' },
      { slug: 'bab-6', no: 6, title: 'Langkah Pion' },
      { slug: 'bab-7', no: 7, title: 'Malam Tanpa Bintang' },
      { slug: 'bab-8', no: 8, title: 'Yang Tersisa' },
    ],
  },
  {
    slug: 'v2',
    numeral: 'II',
    title: 'Runtuhnya Mahkota',
    chapters: [
      { slug: 'bab-1', no: 1, title: 'Takhta Kosong' },
      { slug: 'bab-2', no: 2, title: 'Bara di Utara' },
      { slug: 'bab-3', no: 3, title: 'Janji yang Dilanggar' },
    ],
  },
];
