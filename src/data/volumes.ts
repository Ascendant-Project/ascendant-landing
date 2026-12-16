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
}

export interface Volume {
  slug: string; // nama folder di src/content/bab/
  numeral: string; // angka Romawi yang tampil: I, II, III…
  title: string;
  chapters: Chapter[];
}

export const VOLUMES: Volume[] = [
  {
    slug: 'arc-1',
    numeral: 'I',
    title: 'Before sun and moon',
    chapters: [
      { slug: 'phase-0', no: '0.0', title: 'Song of The Primordial Regression' },
    ],
  },
  {
    slug: 'arc-2',
    numeral: 'II',
    title: 'a Tale for a pale prince and the bright princess',
    chapters: [
      { slug: 'phase-1', no: 1, title: 'A Prince’s Dilemma' },
      { slug: 'phase-2', no: 2, title: 'A Promise Before the Crown' },
      { slug: 'phase-3', no: 3, title: 'She\'s a damsel in courage' },
      { slug: 'phase-4', no: 4, title: '' },
      { slug: 'phase-5', no: 5, title: '' },
      { slug: 'phase-6', no: 6, title: '' },
      { slug: 'phase-7', no: 7, title: '' },
      { slug: 'phase-8', no: 8, title: '' },
      { slug: 'phase-9', no: 9, title: '' },
      { slug: 'phase-10', no: 10, title: '' },
      { slug: 'phase-11', no: 11, title: '' },
      { slug: 'phase-12', no: 12, title: '' },
      { slug: 'phase-13', no: 13, title: '' },
      { slug: 'phase-14', no: 14, title: 'Amphora War' },
      { slug: 'phase-15', no: 15, title: 'Our Pledge' },
      { slug: 'phase-16', no: 16, title: 'Before the Dawn Claimed Her' },
      { slug: 'phase-17', no: 17, title: 'Carrying you' },
      { slug: 'phase-18', no: 18, title: 'Collapse' },
      { slug: 'phase-19', no: 19, title: 'Pale Moon' },
    ],
  },
  {
    slug: 'arc-3',
    numeral: 'III',
    title: 'Exile',
    chapters: [
      { slug: 'phase-20', no: 20, title: 'Witch Hunt' },
      { slug: 'phase-21', no: 21, title: 'Ofukuro' },
      { slug: 'phase-22', no: 22, title: '' },
      { slug: 'phase-23', no: 23, title: '' },
      { slug: 'phase-24', no: 24, title: 'Ruination' },
      { slug: 'phase-25', no: 25, title: 'To our destiny' },
      { slug: 'phase-26', no: 26, title: 'The Rise' },
      { slug: 'phase-27', no: 27, title: 'Despair' },
    ],
  },
  {
    slug: 'arc-4',
    numeral: 'IV',
    title: 'Shattered',
    chapters: [
      { slug: 'phase-28', no: 28, title: 'One Light' },
      { slug: 'phase-29', no: 29, title: 'Stay Alive' },
      { slug: 'phase-30', no: 30, title: 'Ascending' },
      { slug: 'phase-31', no: 31, title: '' },
      { slug: 'phase-32', no: 32, title: '' },
      { slug: 'phase-33', no: 33, title: '' },
      { slug: 'phase-34', no: 34, title: '' },
      { slug: 'phase-35', no: 35, title: '' },
      { slug: 'phase-36', no: 36, title: '' },
      { slug: 'phase-37', no: 37, title: 'Birth' },
      { slug: 'phase-38', no: 38, title: '' },
      { slug: 'phase-39', no: 39, title: '' },
      { slug: 'phase-40', no: 40, title: '' },
      { slug: 'phase-41', no: 41, title: '' },
      { slug: 'phase-42', no: 42, title: '' },
      { slug: 'phase-43', no: 43, title: '' },
    ],
  },
  {
    slug: 'arc-5',
    numeral: 'V',
    title: 'Search you',
    chapters: [
      { slug: 'phase-44', no: 44, title: '' },
      { slug: 'phase-45', no: 45, title: '' },
      { slug: 'phase-46', no: 46, title: '' },
      { slug: 'phase-47', no: 47, title: '' },
      { slug: 'phase-48', no: 48, title: '' },
      { slug: 'phase-49', no: 49, title: '' },
      { slug: 'phase-50', no: 50, title: '' },
      { slug: 'phase-51', no: 51, title: '' },
      { slug: 'phase-52', no: 52, title: '' },
      { slug: 'phase-53', no: 53, title: '' },
      { slug: 'phase-54', no: 54, title: '' },
      { slug: 'phase-55', no: 55, title: '' },
      { slug: 'phase-56', no: 56, title: '' },
      { slug: 'phase-57', no: 57, title: '' },
      { slug: 'phase-58', no: 58, title: '' },
      { slug: 'phase-59', no: 59, title: 'Grimheart' },
      { slug: 'phase-60', no: 60, title: 'Found you' },
      { slug: 'phase-61', no: 61, title: 'For our destiny' },
      { slug: 'phase-62', no: 62, title: 'Thank you' },
    ],
  },
  {
    slug: 'arc-6',
    numeral: 'VI',
    title: 'An endless winter night',
    chapters: [
      { slug: 'phase-63', no: 63, title: 'Light and Shadow' },
      { slug: 'phase-64', no: 64, title: 'Vindication' },
      { slug: 'phase-65', no: 65, title: 'Cycling' },
      { slug: 'phase-66', no: 66, title: 'Echo' },
      { slug: 'phase-67', no: 67, title: 'Wintry Shackles' },
      { slug: 'phase-68', no: 68, title: '' },
      { slug: 'phase-69', no: 69, title: 'Everything I know' },
      { slug: 'phase-70', no: 70, title: '' },
      { slug: 'phase-71', no: 71, title: 'Deep within me' },
      { slug: 'phase-72', no: 72, title: '' },
      { slug: 'phase-73', no: 73, title: '' },
      { slug: 'phase-74', no: 74, title: 'Deep within me' },
      { slug: 'phase-75', no: 75, title: 'Please accept the severity of this fate' },
      { slug: 'phase-76', no: 76, title: 'I’m never going to be lost, never going to look back' },
    ],
  },
  {
    slug: 'arc-7',
    numeral: 'VII',
    title: 'Prelude to Chaos',
    chapters: [
      { slug: 'phase-77', no: 77, title: '' },
      { slug: 'phase-78', no: 78, title: 'Lord of ashes' },
      { slug: 'phase-79', no: 79, title: 'Krone' },
      { slug: 'phase-80', no: 80, title: '' },
      { slug: 'phase-81', no: 81, title: '' },
      { slug: 'phase-82', no: 82, title: '' },
      { slug: 'phase-83', no: 83, title: '' },
      { slug: 'phase-84', no: 84, title: '' },
      { slug: 'phase-85', no: 85, title: '' },
      { slug: 'phase-86', no: 86, title: '' },
      { slug: 'phase-87', no: 87, title: 'Butterfly Effect' },
      { slug: 'phase-88', no: 88, title: '' },
    ],
  },
];
