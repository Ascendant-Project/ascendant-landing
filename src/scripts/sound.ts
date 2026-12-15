/**
 * Efek suara menu, disintesis langsung dengan Web Audio API (tanpa file audio).
 * Default MATI; dinyalakan lewat Pengaturan (setSoundEnabled).
 */
const STORAGE_KEY = 'ascendant:sound';
let ctx: AudioContext | null = null;

export const isSoundEnabled = () => localStorage.getItem(STORAGE_KEY) === 'on';

export function setSoundEnabled(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  if (on) getCtx(); // dibuat di dalam gestur pengguna agar tidak diblokir browser
}

function getCtx() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const ac = getCtx();
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(lp).connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playSound(kind: 'move' | 'select' | 'back') {
  if (!isSoundEnabled()) return;
  try {
    if (kind === 'move') {
      tone(880, 0, 0.12, 0.035);
    } else if (kind === 'select') {
      tone(523.25, 0, 0.9, 0.05, 'triangle');
      tone(783.99, 0.04, 1.1, 0.035);
      tone(130.81, 0, 0.6, 0.06);
    } else {
      tone(440, 0, 0.25, 0.04, 'triangle');
      tone(329.63, 0.06, 0.4, 0.03);
    }
  } catch {
    /* audio tidak tersedia: abaikan */
  }
}
