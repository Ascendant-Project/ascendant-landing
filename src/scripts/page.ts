/**
 * Siklus halaman untuk perpindahan tanpa reload (Astro ClientRouter).
 * Halaman tidak dimuat ulang, jadi musik latar (src/scripts/music.ts) terus berputar.
 * Akibatnya setiap skrip halaman harus:
 *   - dijalankan lewat onPage() (berjalan di halaman pertama & setiap kali pindah halaman), dan
 *   - mendaftarkan event/loop dengan pageSignal(), yang dibatalkan otomatis saat halaman diganti.
 */
import { navigate } from 'astro:transitions/client';

let ctrl = new AbortController();

/** Sinyal yang dibatalkan saat halaman ini ditinggalkan. Pakai di addEventListener(..., { signal }). */
export const pageSignal = () => ctrl.signal;

/** Jalankan fn untuk setiap halaman yang tampil. fn sendiri yang mengecek elemennya ada atau tidak. */
export function onPage(fn: () => void) {
  document.addEventListener('astro:page-load', fn);
}

/** Pindah halaman: di situs ini tanpa reload (musik tetap jalan), ke situs lain secara biasa. */
export function go(href: string) {
  const url = new URL(href, location.href);
  if (url.origin === location.origin) void navigate(url.pathname + url.search + url.hash);
  else location.href = url.href;
}

document.addEventListener('astro:before-swap', () => {
  ctrl.abort();
  ctrl = new AbortController();
});

// Atribut <html> ikut diganti saat pindah halaman: pasang lagi penanda WebGL (lihat BaseLayout).
document.addEventListener('astro:after-swap', () => {
  try {
    const c = document.createElement('canvas');
    if (c.getContext('webgl2') || c.getContext('webgl')) document.documentElement.dataset.webgl = '1';
  } catch {
    /* tanpa WebGL: latar SVG */
  }
});
