/**
 * Pilihan tampilan spektrum (disimpan di localStorage).
 *   main   = spektrum di sepanjang bawah layar utama
 *   button = indikator spektrum di tombol menu yang aktif
 */
export type SpectrumStyle = 'wave' | 'bars' | 'off';
export type SpectrumSlot = 'main' | 'button';

import { pageSignal } from './page';

const DEFAULTS: Record<SpectrumSlot, SpectrumStyle> = { main: 'wave', button: 'bars' };
const STYLES: SpectrumStyle[] = ['wave', 'bars', 'off'];
const key = (slot: SpectrumSlot) => `ascendant:spectrum:${slot}`;
const EVENT = 'ascendant:spectrum-style';

export function getSpectrumStyle(slot: SpectrumSlot): SpectrumStyle {
  const v = localStorage.getItem(key(slot)) as SpectrumStyle | null;
  return v && STYLES.includes(v) ? v : DEFAULTS[slot];
}

export function setSpectrumStyle(slot: SpectrumSlot, style: SpectrumStyle) {
  localStorage.setItem(key(slot), style);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { slot, style } }));
}

/** Panggil cb sekarang dan setiap kali pilihan untuk slot ini berubah. */
export function onSpectrumStyle(slot: SpectrumSlot, cb: (style: SpectrumStyle) => void) {
  cb(getSpectrumStyle(slot));
  window.addEventListener(EVENT, (e) => {
    const d = (e as CustomEvent<{ slot: SpectrumSlot; style: SpectrumStyle }>).detail;
    if (d.slot === slot) cb(d.style);
  }, { signal: pageSignal() });
}
