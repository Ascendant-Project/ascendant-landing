/** Partikel abu & bara yang melayang naik. Mati otomatis bila prefers-reduced-motion. */
type P = { x: number; y: number; r: number; vy: number; sway: number; phase: number; a: number; ember: boolean };

import { pageSignal } from './page';
import { isBackgroundPaused, onBackgroundChange } from './background';

export function startAsh(canvas: HTMLCanvasElement) {
  const signal = pageSignal();
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0;
  let parts: P[] = [];

  const spawn = (anywhere: boolean): P => ({
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : h + 10,
    r: Math.random() * 1.4 + 0.4,
    vy: Math.random() * 14 + 6, // px per detik — sangat pelan
    sway: Math.random() * 18 + 6,
    phase: Math.random() * Math.PI * 2,
    a: Math.random() * 0.45 + 0.15,
    ember: Math.random() < 0.18,
  });

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(90, (w * h) / 16000));
    parts = Array.from({ length: count }, () => spawn(true));
  }

  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx!.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.y -= p.vy * dt;
      p.phase += dt * 0.6;
      const x = p.x + Math.sin(p.phase) * p.sway;
      const fade = Math.min(1, p.y / (h * 0.35)); // memudar mendekati atas
      if (p.y < -10) Object.assign(p, spawn(false));
      ctx!.beginPath();
      ctx!.arc(x, p.y, p.r, 0, Math.PI * 2);
      ctx!.fillStyle = p.ember
        ? `rgba(201,165,92,${p.a * fade})`
        : `rgba(196,190,178,${p.a * 0.7 * fade})`;
      ctx!.fill();
    }
    raf = requestAnimationFrame(frame);
  }

  const run = () => {
    cancelAnimationFrame(raf);
    if (motion.matches || document.hidden) {
      ctx!.clearRect(0, 0, w, h);
      return;
    }
    if (isBackgroundPaused()) return; // partikel berhenti di tempat
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  resize();
  run();
  addEventListener('resize', resize, { signal });
  motion.addEventListener('change', run, { signal });
  onBackgroundChange(run, signal);
  document.addEventListener('visibilitychange', run, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(raf));
}
