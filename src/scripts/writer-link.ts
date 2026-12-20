/**
 * Pintu rahasia ke Ascendant Writer (halaman admin penulis): ketik "writer" di layar judul/menu.
 * Hanya aktif saat `astro dev`; pada build publik blok ini dibuang (import.meta.env.DEV = false),
 * jadi tidak ada jejaknya di situs yang diterbitkan.
 */
const WRITER_URL = 'http://127.0.0.1:5174/';
const CODE = 'writer';

export function initWriterLink(signal: AbortSignal) {
  if (!import.meta.env.DEV) return;
  let typed = '';
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      typed = (typed + e.key.toLowerCase()).slice(-CODE.length);
      if (typed === CODE) {
        typed = '';
        window.open(WRITER_URL, '_blank', 'noopener');
      }
    },
    { signal },
  );
}
