/**
 * Indikator menu aktif berbentuk spektrum: batang vertikal tipis yang memantul
 * simetris ke atas & bawah, bergerak mengikuti BGM. Satu canvas dipakai bersama
 * dan meluncur ke item menu yang sedang aktif (hover / keyboard / tap).
 */
import { getAnalyser } from './music';
import { onSpectrumStyle, type SpectrumStyle } from './spectrum-settings';
import { pageSignal } from './page';

export const MENU_WAVE = {
  bars: 72,            // jumlah batang
  barWidth: 1.5,       // tebal batang (px)
  height: 2.2,         // tinggi area dibanding tinggi item menu
  spread: 0.55,        // lebar area batang spektrum dibanding lebar menu
  lineSpread: 0.95,    // lebar garis cahaya biru di belakangnya
  lineColor: [143, 201, 232] as const, // warna garis cahaya (biru es)
  lineBrightness: 0.8, // kecerahan garis cahaya
  brightness: 0.55,    // kecerahan (jangan terlalu terang agar teks tetap terbaca)
  idle: 0.35,          // gerak saat musik tidak jalan
  color: [214, 232, 248] as const, // putih kebiruan (R, G, B)
};

export function startMenuWave(menu: HTMLElement, canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const signal = pageSignal();
  const stage = menu.closest<HTMLElement>('[data-stage]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const N = MENU_WAVE.bars;
  const level = new Float32Array(N);
  let freq: Uint8Array<ArrayBuffer> | null = null;
  let w = 0, h = 0, dpr = 1, raf = 0;
  let y = NaN;            // posisi tengah canvas saat ini (px, relatif ke menu)
  let grow = 0;           // 0 → 1 saat item baru aktif
  let last: Element | null = null;
  const [cr, cg, cb] = MENU_WAVE.color;
  let style: SpectrumStyle = 'bars';
  // model Gelombang: beberapa garis sinus tipis dengan karakter berbeda
  const waves = [
    { f: 3.1, s: 1.6, p: 0.0, a: 1.0, o: 0.75 },
    { f: 4.3, s: -1.2, p: 1.7, a: 0.8, o: 0.55 },
    { f: 2.2, s: 0.9, p: 3.4, a: 0.65, o: 0.45 },
    { f: 5.6, s: -2.1, p: 4.6, a: 0.5, o: 0.35 },
  ];

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const item = menu.querySelector<HTMLElement>('.menu-item');
    w = Math.round(menu.clientWidth * MENU_WAVE.lineSpread);
    h = Math.round((item?.offsetHeight || 52) * MENU_WAVE.height);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  /** Bentuk dasar seperti contoh: punuk besar di tengah, punuk kecil di kiri-kanan. */
  function envelope(u: number, t: number) {
    const hump = (c: number, s: number, a: number) => a * Math.exp(-((u - c) ** 2) / (2 * s * s));
    const drift = Math.sin(t * 0.25) * 0.04;
    const v =
      hump(0 + drift, 0.16, 1) +
      hump(-0.55 - drift, 0.11, 0.55) +
      hump(0.52 + drift, 0.1, 0.45) +
      hump(0.85, 0.07, 0.25) +
      hump(-0.85, 0.07, 0.2);
    return Math.min(1, v) * (1 - Math.abs(u) ** 6); // ujung memudar
  }

  function sample(t: number) {
    const an = getAnalyser();
    if (an) {
      if (!freq || freq.length !== an.frequencyBinCount) freq = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(freq);
    }
    const half = N / 2;
    for (let i = 0; i < N; i++) {
      // tengah = nada rendah, pinggir = nada tinggi; kiri & kanan cermin
      const d = Math.abs(i + 0.5 - half) / half;
      let e: number;
      if (an && freq) {
        const bin = Math.floor(Math.pow(freq.length * 0.5, d) );
        e = Math.pow(freq[Math.min(bin + 1, freq.length - 1)] / 255, 1.4);
      } else {
        e = MENU_WAVE.idle * (0.6 + 0.4 * Math.sin(t * 1.4 + i * 0.45) * Math.sin(t * 0.9 - i * 0.2));
      }
      const target = 0.4 + 0.6 * e;
      level[i] += (target - level[i]) * (target > level[i] ? 0.45 : 0.12);
    }
  }

  /** Garis cahaya biru horizontal di belakang batang: pendar lebar + inti tipis. */
  function drawLine() {
    const [lr, lg, lb] = MENU_WAVE.lineColor;
    const a = MENU_WAVE.lineBrightness * grow;
    const mk = (alpha: number) => {
      const l = g!.createLinearGradient(0, 0, w, 0);
      l.addColorStop(0, `rgba(${lr},${lg},${lb},0)`);
      l.addColorStop(0.2, `rgba(${lr},${lg},${lb},${alpha * 0.35})`);
      l.addColorStop(0.5, `rgba(${lr},${lg},${lb},${alpha})`);
      l.addColorStop(0.8, `rgba(${lr},${lg},${lb},${alpha * 0.35})`);
      l.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
      return l;
    };
    // pendar: beberapa lapis makin tebal makin redup
    for (const [th, k] of [[10, 0.06], [5, 0.12], [2.5, 0.25]] as const) {
      g!.fillStyle = mk(a * k);
      g!.fillRect(0, h / 2 - th / 2, w, th);
    }
    g!.fillStyle = mk(a);
    g!.fillRect(0, h / 2 - 0.5, w, 1);
  }

  /** Model Gelombang: garis-garis sinus yang membesar mengikuti musik. */
  function drawWaves(t: number) {
    const bw = w * (MENU_WAVE.spread / MENU_WAVE.lineSpread);
    const x0 = (w - bw) / 2;
    const steps = 90;
    g!.lineWidth = 1;
    for (const L of waves) {
      g!.beginPath();
      for (let k = 0; k <= steps; k++) {
        const u = (k / steps - 0.5) * 2;
        const li = Math.min(N - 1, Math.floor(((u + 1) / 2) * N));
        const amp = envelope(u, t) * level[li] * grow * h * 0.42 * L.a;
        const y = h / 2 + amp * Math.sin(u * L.f * Math.PI + t * L.s + L.p);
        const x = x0 + (k / steps) * bw;
        k === 0 ? g!.moveTo(x, y) : g!.lineTo(x, y);
      }
      g!.strokeStyle = `rgba(${cr},${cg},${cb},${MENU_WAVE.brightness * L.o * 1.4 * grow})`;
      g!.stroke();
    }
  }

  function draw(t: number) {
    g!.setTransform(dpr, 0, 0, dpr, 0, 0);
    g!.clearRect(0, 0, w, h);
    if (style === 'off') return;
    if (style === 'wave') {
      drawLine();
      drawWaves(t);
      return;
    }
    // gradasi vertikal: paling terang di garis tengah, memudar ke ujung batang
    const grad = g!.createLinearGradient(0, 0, 0, h);
    const a = MENU_WAVE.brightness * grow;
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
    grad.addColorStop(0.5, `rgba(${cr},${cg},${cb},${a})`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    drawLine();
    g!.fillStyle = grad;
    const bw = w * (MENU_WAVE.spread / MENU_WAVE.lineSpread); // lebar area batang
    const x0 = (w - bw) / 2;
    const gap = bw / N;
    for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N - 0.5) * 2;
      const amp = envelope(u, t) * level[i] * grow;
      const bh = Math.max(1, amp * h * 0.96);
      const x = x0 + i * gap + (gap - MENU_WAVE.barWidth) / 2;
      g!.fillRect(x, (h - bh) / 2, MENU_WAVE.barWidth, bh);
    }
  }

  /** Geser canvas ke item aktif dengan halus. */
  function follow(instant: boolean, dt = 0) {
    const item = menu.querySelector<HTMLElement>('.menu-item[data-active="true"]');
    if (!item) return;
    if (item !== last) {
      last = item;
      grow = instant ? 1 : 0; // muncul ulang dari kecil setiap pindah item
    }
    const target = item.offsetTop + item.offsetHeight / 2;
    // meluncur berdasarkan waktu (bukan per frame) agar sama cepat di perangkat lambat
    y = Number.isNaN(y) || instant ? target : y + (target - y) * (1 - Math.exp(-dt * 18));
    canvas.style.transform = `translate(-50%, ${y - h / 2}px)`;
  }

  const t0 = performance.now();
  let prev = t0;
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (stage && stage.dataset.state !== 'menu') return; // hemat: hanya saat menu tampil
    const t = (now - t0) / 1000;
    follow(false, dt);
    grow = Math.min(1, grow + dt / 0.2); // ±200 ms
    sample(t);
    draw(t);
  }
  function run() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    if (motion.matches) {
      // tanpa animasi: gambar diam, ikut item aktif saat berganti
      level.fill(0.6);
      follow(true);
      draw(0);
    } else {
      prev = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  resize();
  onSpectrumStyle('button', (s) => {
    style = s;
    if (motion.matches) draw(0);
  });
  run();
  addEventListener('resize', () => {
    resize();
    follow(true);
    if (motion.matches) draw(0);
  }, { signal });
  motion.addEventListener('change', run, { signal });
  document.addEventListener('visibilitychange', run, { signal });
  // mode tanpa animasi: perbarui saat item aktif berganti
  const mo = new MutationObserver(() => {
    if (motion.matches) {
      follow(true);
      draw(0);
    }
  });
  mo.observe(menu, { subtree: true, attributes: true, attributeFilter: ['data-active'] });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(raf);
    mo.disconnect();
  });
}
