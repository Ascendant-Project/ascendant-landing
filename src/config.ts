import { withBase } from './lib/url';

/** Pengaturan situs. Ganti nilai placeholder sebelum rilis. */
export const SITE = {
  title: 'Ascendant',
  // Halaman daftar isi (volume & bab). Tautan tiap bab diatur di src/data/volumes.ts.
  readUrl: withBase('/baca'),
  // Versi cerita di Wattpad (dibuka di tab baru).
  wattpadUrl: 'https://www.wattpad.com/story/421675246-ascendant',
  // Tautan tiap bab di Wattpad, kunci = "<slug volume>/<slug bab>".
  wattpadChapters: {
    'arc-2/phase-1': 'https://www.wattpad.com/1679853903-ascendant-ch-01-a-prince%27s-dilemma',
    'arc-2/phase-4': 'https://www.wattpad.com/1679854334-ascendant-ch-02-to-the-young-dawn',
    'arc-2/phase-2': 'https://www.wattpad.com/1679854686-ascendant-ch-03-their-promise-before-the-crown',
  } as Record<string, string>,
  description:
    "This isn't a story of heroism, nor of love. It's the tale of a broken idealist who lost everything he believed in.",
  ogImage: withBase('/og-image.webp'),
  music: {
    // Taruh file musik di public/audio/ lalu sesuaikan nama file di sini.
    // Pakai musik buatan sendiri atau yang lisensinya jelas (bukan OST game).
    src: withBase('/audio/In%20the%20Name%20of%20Scattering%20Time.mp3'), // spasi di nama file ditulis %20
    volume: 0.4, // 0–1
    defaultOn: true, // mulai setelah pengunjung menekan tombol di layar pembuka
  },
} as const;
