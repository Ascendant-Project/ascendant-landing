/**
 * Saklar jeda untuk animasi latar (scene 3D, partikel abu, spektrum bawah, kabut).
 * Saat dijeda, latar tinggal gambar diam supaya ringan. Musik tidak ikut dijeda.
 */
const EVENT = 'ascendant:background';
let paused = false;

export const isBackgroundPaused = () => paused;

export function setBackgroundPaused(on: boolean) {
  paused = on;
  document.documentElement.toggleAttribute('data-bg-paused', on);
  document.dispatchEvent(new Event(EVENT));
}

/** Panggil fn setiap kali latar dijeda atau dilanjutkan. */
export function onBackgroundChange(fn: () => void, signal: AbortSignal) {
  document.addEventListener(EVENT, fn, { signal });
}
