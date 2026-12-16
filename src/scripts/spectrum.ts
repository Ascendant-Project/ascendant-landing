/**
 * Spektrum audio di sepanjang bawah layar: beberapa garis gelombang bercahaya
 * yang bergerak mengikuti BGM. Nada rendah di tengah (puncak tertinggi), nada
 * tinggi ke arah pinggir. Tanpa musik, garis tetap bergerak tenang.
 */
import { getAnalyser } from './music';
import { pageSignal } from './page';
import { isBackgroundPaused, onBackgroundChange } from './background';
import { onSpectrumStyle, type SpectrumStyle } from './spectrum-settings';

export const SPECTRUM = {
  lines: 7,            // jumlah garis gelombang
  baseline: 1,     // posisi garis dasar dari atas layar (0–1)
  peak: 0.11,          // tinggi puncak maksimal (porsi tinggi layar)
  smooth: 4,           // kehalusan bentuk gelombang (0 = runcing)
  idle: 0.18,          // gerak saat tidak ada musik (0 = diam)
  brightness: 1.0,     // kecerahan garis
  color: [200, 228, 255] as const, // putih kebiruan (R, G, B)
  dots: 40,            // titik cahaya kecil
  rays: 14,            // garis vertikal tipis
  barGap: 9,           // jarak antar-batang untuk model Batang (px)
  barWidth: 1.5,       // tebal batang (px)
};

export function startSpectrum(canvas: HTMLCanvasElement) {
  const signal = pageSignal();
  const g = canvas.getContext('2d');
  if (!g) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const BANDS = 32;
  const energy = new Float32Array(BANDS);  // energi per pita (dihaluskan terhadap waktu)
  const shape = new Float32Array(BANDS);   // energi yang juga dihaluskan antar-pita
  const tmp = new Float32Array(BANDS);
  let freq: Uint8Array<ArrayBuffer> | null = null;
  let w = 0, h = 0, dpr = 1, raf = 0;
  const [cr, cg, cb] = SPECTRUM.color;
  const rgba = (a: number) => `rgba(${cr},${cg},${cb},${a})`;
  let style: SpectrumStyle = 'wave';

  // tiap garis punya karakter sendiri
  const lines = Array.from({ length: SPECTRUM.lines }, (_, i) => ({
    amp: 0.45 + Math.random() * 0.6,
    freq: 2.5 + Math.random() * 3.5,
    speed: (0.15 + Math.random() * 0.35) * (i % 2 ? 1 : -1),
    phase: Math.random() * Math.PI * 2,
    shift: (Math.random() - 0.5) * 0.12, // geser puncak sedikit ke kiri/kanan
    alpha: 0.25 + Math.random() * 0.45,
  }));
  const dots = Array.from({ length: SPECTRUM.dots }, () => ({
    x: Math.random(), y: Math.random(), s: Math.random(), v: 0.2 + Math.random() * 0.8,
  }));
  const rays = Array.from({ length: SPECTRUM.rays }, () => ({
    x: 0.1 + Math.random() * 0.8, len: 0.3 + Math.random() * 0.7, ph: Math.random() * 10,
  }));

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  /** Ambil energi tiap pita dari analyser (skala log, nada rendah dulu). */
  function sample(t: number) {
    const an = getAnalyser();
    if (an) {
      if (!freq || freq.length !== an.frequencyBinCount) freq = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(freq);
      const n = freq.length;
      for (let b = 0; b < BANDS; b++) {
        // pita logaritmik ±40 Hz – 12 kHz
        const lo = Math.floor(Math.pow(n * 0.55, b / BANDS)) + 1;
        const hi = Math.max(lo + 1, Math.floor(Math.pow(n * 0.55, (b + 1) / BANDS)) + 1);
        let s = 0;
        for (let k = lo; k < hi && k < n; k++) s += freq[k];
        const v = Math.pow(s / (hi - lo) / 255, 1.6) * (1 + b / BANDS); // angkat nada tinggi sedikit
        energy[b] += (v - energy[b]) * (v > energy[b] ? 0.5 : 0.12);
      }
    } else {
      // tanpa musik: denyut tenang
      for (let b = 0; b < BANDS; b++) {
        const v = SPECTRUM.idle * (0.5 + 0.5 * Math.sin(t * 0.6 + b * 0.35)) * (1 - b / BANDS * 0.6);
        energy[b] += (v - energy[b]) * 0.05;
      }
    }
  }

  /** Haluskan antar-pita supaya gelombang melengkung, tidak runcing. */
  function smoothShape() {
    shape.set(energy);
    for (let pass = 0; pass < SPECTRUM.smooth; pass++) {
      for (let b = 0; b < BANDS; b++) {
        const l = shape[Math.max(0, b - 1)], r = shape[Math.min(BANDS - 1, b + 1)];
        tmp[b] = l * 0.25 + shape[b] * 0.5 + r * 0.25;
      }
      shape.set(tmp);
    }
  }

  /** Energi di posisi u (0 = tengah, 1 = pinggir), diinterpolasi halus. */
  function energyAt(u: number) {
    const f = Math.min(Math.abs(u), 0.999) * (BANDS - 1);
    const i = Math.floor(f), k = f - i;
    const a = shape[i], b = shape[Math.min(i + 1, BANDS - 1)];
    return a + (b - a) * (k * k * (3 - 2 * k));
  }

  /** Model Batang: batang vertikal tipis dari garis dasar, cermin pendek di bawahnya. */
  function drawBars(base: number, peakPx: number) {
    const B = SPECTRUM.brightness;
    const n = Math.max(24, Math.floor(w / SPECTRUM.barGap));
    const gap = w / n;
    const up = g!.createLinearGradient(0, base - peakPx * 1.2, 0, base);
    up.addColorStop(0, rgba(0));
    up.addColorStop(1, rgba(0.85 * B));
    const down = g!.createLinearGradient(0, base, 0, base + peakPx * 0.4);
    down.addColorStop(0, rgba(0.35 * B));
    down.addColorStop(1, rgba(0));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * 2;
      const env = Math.pow(Math.cos(Math.min(1, Math.abs(u)) * Math.PI / 2), 0.6);
      const bh = Math.max(2, energyAt(u) * peakPx * 1.15 * env);
      const x = i * gap + (gap - SPECTRUM.barWidth) / 2;
      g!.fillStyle = up;
      g!.fillRect(x, base - bh, SPECTRUM.barWidth, bh);
      g!.fillStyle = down;
      g!.fillRect(x, base, SPECTRUM.barWidth, bh * 0.35);
    }
  }

  function draw(t: number) {
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    g!.clearRect(0, 0, w, h);
    if (style === 'off') return;
    g!.globalCompositeOperation = 'lighter';
    g!.lineCap = 'round';
    g!.lineJoin = 'round';

    const H = innerHeight;
    const base = h - (1 - SPECTRUM.baseline) * H; // garis dasar dalam koordinat canvas
    const peakPx = SPECTRUM.peak * H;
    const step = Math.max(3, w / 260);
    const B = SPECTRUM.brightness;

    if (style === 'bars') {
      drawBars(base, peakPx);
      drawGlow(base, peakPx);
      return;
    }

    // garis vertikal tipis yang berdenyut
    for (const r of rays) {
      const e = energyAt((r.x - 0.5) * 2);
      const a = (0.04 + e * 0.25) * (0.5 + 0.5 * Math.sin(t * 0.8 + r.ph)) * B;
      const x = r.x * w;
      const top = base - peakPx * r.len, bot = Math.min(h, base + peakPx * r.len * 0.5);
      const grad = g!.createLinearGradient(0, top, 0, bot);
      grad.addColorStop(0, rgba(0));
      grad.addColorStop(0.5, rgba(a));
      grad.addColorStop(1, rgba(0));
      g!.fillStyle = grad;
      g!.fillRect(x, top, 1, bot - top);
    }

    // garis-garis gelombang
    for (const L of lines) {
      g!.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        const u = (x / w - 0.5) * 2;                      // -1 … 1
        const env = Math.pow(Math.cos(Math.min(1, Math.abs(u)) * Math.PI / 2), 0.7); // pinggir landai
        const e = energyAt(u - L.shift);
        const wave = Math.sin(u * L.freq * Math.PI + t * L.speed * 3 + L.phase);
        const swell = Math.sin(u * 1.3 + t * 0.2 + L.phase) * 0.35;
        const y = base - (e * peakPx * L.amp * (0.65 + 0.35 * wave) + (wave * 0.06 + swell * 0.05) * peakPx) * env;
        x === 0 ? g!.moveTo(x, y) : g!.lineTo(x, y);
      }
      // lapisan lebar redup (pendar) + lapisan tipis terang
      g!.strokeStyle = rgba(L.alpha * 0.12 * B);
      g!.lineWidth = 6;
      g!.stroke();
      g!.strokeStyle = rgba(L.alpha * B);
      g!.lineWidth = 1;
      g!.stroke();
    }

    // titik cahaya kecil yang naik pelan
    for (const d of dots) {
      const yy = ((d.y - t * 0.01 * d.v) % 1 + 1) % 1;
      const x = d.x * w;
      const e = energyAt((d.x - 0.5) * 2);
      const y = base - yy * peakPx * 1.2;
      const a = (0.15 + e * 0.7) * Math.sin(yy * Math.PI) * B;
      g!.fillStyle = rgba(a);
      g!.fillRect(x, y, 1 + d.s, 1 + d.s);
    }

    drawGlow(base, peakPx);
  }

  /** Pendar di garis dasar, paling terang di tengah
   *  (lingkaran yang dipipihkan jadi elips, agar memudar halus tanpa tepi). */
  function drawGlow(base: number, peakPx: number) {
    const B = SPECTRUM.brightness;
    g!.save();
    g!.translate(w / 2, base);
    g!.scale((w * 0.45) / peakPx, 1);
    const glow = g!.createRadialGradient(0, 0, 0, 0, 0, peakPx);
    glow.addColorStop(0, rgba((0.06 + energyAt(0) * 0.12) * B));
    glow.addColorStop(1, rgba(0));
    g!.fillStyle = glow;
    g!.fillRect(-peakPx, -peakPx, peakPx * 2, peakPx * 2);
    g!.restore();
  }

  const t0 = performance.now();
  function loop() {
    const t = (performance.now() - t0) / 1000;
    sample(t);
    smoothShape();
    draw(t);
    raf = requestAnimationFrame(loop);
  }
  function run() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    if (motion.matches || isBackgroundPaused()) {
      // tanpa animasi: satu gambar tenang
      energy.fill(SPECTRUM.idle * 0.6);
      smoothShape();
      draw(0);
    } else loop();
  }

  resize();
  onSpectrumStyle('main', (s) => {
    style = s;
    if (motion.matches || isBackgroundPaused()) draw(0);
  });
  run();
  addEventListener('resize', () => {
    resize();
    if (motion.matches || isBackgroundPaused()) draw(0);
  }, { signal });
  motion.addEventListener('change', run, { signal });
  onBackgroundChange(run, signal);
  document.addEventListener('visibilitychange', run, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(raf));
}
