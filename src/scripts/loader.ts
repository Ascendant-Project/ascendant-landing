/**
 * Layar loading berpersentase untuk scene 3D. Angkanya mengikuti kemajuan asli
 * (modul Three.js, lalu unduhan model karakter) dan bergeraknya dihaluskan.
 */
import { pageSignal } from './page';

const TIMEOUT = 15000; // jaringan macet: tetap buka halaman setelah ini (ms)

export function startLoader(el: HTMLElement, onDone?: () => void) {
  delete el.dataset.done; // bisa dipakai ulang
  const signal = pageSignal();
  const label = el.querySelector<HTMLElement>('[data-loader-pct]')!;
  const bar = el.querySelector<HTMLElement>('[data-loader-bar]')!;
  let target = 0;
  let shown = 0;
  let raf = 0;

  function step() {
    shown += Math.min((target - shown) * 0.15, 0.025);
    const done = target >= 1 && shown > 0.995;
    if (done) shown = 1;
    label.textContent = `${Math.round(shown * 100)}%`;
    bar.style.transform = `scaleX(${shown})`;
    if (done) {
      el.dataset.done = 'true';
      clearTimeout(timer);
      onDone?.();
    } else raf = requestAnimationFrame(step);
  }

  const set = (p: number) => {
    target = Math.max(target, Math.min(1, p)); // angka tidak pernah mundur
  };
  const timer = window.setTimeout(() => set(1), TIMEOUT);
  raf = requestAnimationFrame(step);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  });
  return { set };
}
