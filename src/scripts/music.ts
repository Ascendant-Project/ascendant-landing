/**
 * Musik latar. File: public/audio/… (atur di src/config.ts → SITE.music).
 * Browser memblokir autoplay, jadi musik baru mulai setelah gestur pertama pengguna
 * (menekan tombol di layar pembuka). Preferensi nyala/mati disimpan di localStorage.
 */
import { SITE } from '../config';

const KEY = 'ascendant:music';
let audio: HTMLAudioElement | null = null;
let raf = 0;
let started = false; // sudah ada gestur pengguna & musik diminta jalan
let suppressed = false; // dibungkam sementara (mis. di halaman baca), preferensi pengguna tidak diubah

export const isMusicEnabled = () => {
  const v = localStorage.getItem(KEY);
  return v ? v === 'on' : SITE.music.defaultOn;
};

function el() {
  if (!audio) {
    audio = new Audio(SITE.music.src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audio.addEventListener('error', () =>
      console.info(`[musik] File tidak ditemukan: ${SITE.music.src}. Taruh file musik di folder public/audio/.`),
    );
  }
  return audio;
}

/* ---- Penganalisis frekuensi untuk visual spektrum ----
 * Setelah elemen audio disambungkan ke AudioContext, suaranya hanya keluar lewat
 * context itu. Jadi sambungan baru dibuat saat context benar-benar berjalan
 * (kalau context masih ditahan browser, musik akan ikut bisu). */
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;

function attachAnalyser() {
  if (analyser) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  try {
    ctx ??= new AC();
  } catch {
    return;
  }
  const connect = () => {
    if (analyser || !ctx || ctx.state !== 'running') return;
    try {
      const src = ctx.createMediaElementSource(el());
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      an.smoothingTimeConstant = 0.82;
      src.connect(an);
      an.connect(ctx.destination);
      analyser = an;
    } catch {/* tidak didukung: visual tetap jalan dengan gerak tenang */}
  };
  if (ctx.state === 'running') connect();
  else ctx.resume().then(connect, () => {});
}

/** Untuk visual spektrum; null bila musik belum/tidak berjalan lewat Web Audio. */
export const getAnalyser = () => (audio && !audio.paused ? analyser : null);

function fadeTo(target: number, ms: number, done?: () => void) {
  const a = el();
  cancelAnimationFrame(raf);
  const from = a.volume;
  const t0 = performance.now();
  const step = (now: number) => {
    // timestamp rAF bisa sedikit lebih awal dari t0 → jaga agar 0 ≤ k ≤ 1
    const k = Math.min(1, Math.max(0, (now - t0) / ms));
    a.volume = from + (target - from) * k;
    if (k < 1) raf = requestAnimationFrame(step);
    else done?.();
  };
  raf = requestAnimationFrame(step);
}

/** Panggil di dalam event gestur pengguna (klik/tombol/tap). */
export function startMusic() {
  started = true;
  if (!isMusicEnabled() || document.hidden || suppressed) return;
  const a = el();
  attachAnalyser(); // dipanggil di dalam gestur, jadi AudioContext boleh berjalan
  a.play()
    .then(() => fadeTo(SITE.music.volume, 2500))
    .catch(() => {/* diblokir atau file tidak ada: diam saja */});
}

/**
 * Coba putar sejak halaman dimuat. Browser umumnya memblokir audio sebelum ada
 * interaksi; jika diblokir, musik dimulai pada interaksi pertama (klik, tap, tombol).
 */
export function startMusicOnLoad() {
  started = true;
  if (!isMusicEnabled() || suppressed) return;
  el()
    .play()
    .then(() => {
      fadeTo(SITE.music.volume, 2500);
      attachAnalyser(); // autoplay diizinkan → biasanya AudioContext juga boleh jalan
    })
    .catch(() => {
      const events = ['pointerdown', 'keydown', 'touchend', 'click'] as const;
      const kick = () => {
        events.forEach((ev) => window.removeEventListener(ev, kick, true));
        startMusic();
      };
      events.forEach((ev) => window.addEventListener(ev, kick, { capture: true, passive: true }));
    });
}

/**
 * Bungkam musik sementara tanpa mengubah pilihan nyala/mati pengguna.
 * Dipakai halaman baca: musik memudar saat bab dibuka, lalu lanjut dari posisi yang sama
 * saat kembali ke daftar isi / menu (lewat startMusicOnLoad di halaman itu).
 */
export function suppressMusic(on: boolean, fadeMs = 1500) {
  suppressed = on;
  if (on) stopMusic(fadeMs);
}

export function stopMusic(ms = 800) {
  if (!audio || audio.paused) return;
  fadeTo(0, ms, () => audio?.pause());
}

export function setMusicEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) startMusic();
  else stopMusic();
}

// Jeda saat tab disembunyikan, lanjut saat kembali.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMusic(400);
  else if (started) startMusic();
});
