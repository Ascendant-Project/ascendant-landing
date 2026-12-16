/**
 * Halaman pembaca bab.
 *  - Pengaturan baca (ukuran, huruf, jarak baris, lebar) tersimpan di localStorage.
 *  - Posisi baca tersimpan per bab dan dipulihkan saat bab dibuka lagi.
 *  - Bilah atas menyingkir saat menggulir ke bawah, muncul lagi saat menggulir ke atas.
 *  - ← → pindah bab, Esc ke daftar isi. Tombol di akhir bab = gaya menu utama (spektrum + suara).
 */
import { playSound } from './sound';
import { withBase } from '../lib/url';
import { suppressMusic } from './music';
import { go, pageSignal } from './page';
import { applyLang } from './i18n';
import { startMenuWave } from './menu-wave';
import { LAST_KEY } from './read-screen';

const PREF_KEY = 'ascendant:reader';
const posKey = (id: string) => `ascendant:pos:${id}`;
type Prefs = Record<'size' | 'font' | 'lh' | 'width' | 'align', string>;
const DEFAULT_PREFS: Prefs = { size: 'm', font: 'garamond', lh: 'normal', width: 'normal', align: 'left' };
const ATTR: Record<keyof Prefs, string> = { size: 'readerSize', font: 'readerFont', lh: 'readerLh', width: 'readerWidth', align: 'readerAlign' };

export function initReader(root: HTMLElement) {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const signal = pageSignal();
  const id = root.dataset.chapterId!;
  const bar = root.querySelector<HTMLElement>('[data-reader-bar]')!;
  const progress = root.querySelector<HTMLElement>('[data-reader-progress]')!;
  const dialog = root.querySelector<HTMLDialogElement>('[data-reader-settings]')!;
  const navWrap = root.querySelector<HTMLElement>('[data-end-nav-wrap]')!;
  const nav = root.querySelector<HTMLElement>('[data-end-nav]')!;
  const wave = nav.querySelector<HTMLCanvasElement>('[data-menu-wave]')!;
  const items = [...nav.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
  const linkPrev = nav.querySelector<HTMLAnchorElement>('[data-nav="prev"]');
  const linkNext = nav.querySelector<HTMLAnchorElement>('[data-nav="next"]');
  const tocHref = withBase('/baca');

  applyLang();
  localStorage.setItem(LAST_KEY, id);

  /* ---------- Musik latar: mati selama membaca ---------- */
  // memudar pelan; saat meninggalkan bab, halaman berikutnya (daftar isi/menu) melanjutkannya
  suppressMusic(true);
  signal.addEventListener('abort', () => suppressMusic(false));

  /* ---------- Pindah halaman: tirai gelap + musik memudar ---------- */
  function leave(href: string) {
    if (root.dataset.state === 'leaving') return;
    savePos();
    root.dataset.state = 'leaving'; // tirai gelap; musik tetap berputar ke halaman berikutnya
    setTimeout(() => go(href), reduced() ? 0 : 750);
  }
  root.querySelectorAll<HTMLAnchorElement>('[data-reader-toc], [data-nav]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      playSound(a.dataset.nav && a.dataset.nav !== 'toc' ? 'select' : 'back');
      leave(a.href);
    }),
  );
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && root.dataset.state === 'leaving') {
      root.dataset.state = 'menu';
    }
  }, { signal });

  /* ---------- Posisi baca & progres ---------- */
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const ratio = () => Math.min(1, Math.max(0, scrollY / maxScroll()));
  function savePos() {
    localStorage.setItem(posKey(id), ratio().toFixed(4));
  }
  function restorePos() {
    const r = Number(localStorage.getItem(posKey(id)));
    if (r > 0.02 && r < 0.97) scrollTo({ top: r * maxScroll(), behavior: 'auto' });
  }
  // tunggu huruf termuat supaya tinggi halaman sudah final
  document.fonts.ready.then(restorePos);

  let lastY = scrollY;
  let ticking = false;
  let saveTimer = 0;
  function onScroll() {
    ticking = false;
    const y = scrollY;
    const r = ratio();
    progress.style.transform = `scaleX(${r})`;
    // bilah atas: sembunyi saat turun, muncul saat naik / di paling atas / di akhir bab
    if (y < 80 || r > 0.98 || y < lastY - 6) bar.dataset.hidden = 'false';
    else if (y > lastY + 6 && !bar.contains(document.activeElement)) bar.dataset.hidden = 'true';
    lastY = y;
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(savePos, 300);
  }
  addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    },
    { passive: true, signal },
  );
  addEventListener('resize', onScroll, { signal });
  addEventListener('pagehide', savePos, { signal });
  signal.addEventListener('abort', () => clearTimeout(saveTimer));
  bar.addEventListener('focusin', () => (bar.dataset.hidden = 'false'));
  onScroll();

  /* ---------- Pengaturan baca ---------- */
  const loadPrefs = (): Prefs => {
    try {
      return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  };
  const selects = [...dialog.querySelectorAll<HTMLSelectElement>('[data-reader-pref]')];
  function applyPrefs(p: Prefs) {
    const keep = ratio(); // pertahankan posisi baca saat ukuran teks berubah
    (Object.keys(ATTR) as (keyof Prefs)[]).forEach((k) => (document.documentElement.dataset[ATTR[k]] = p[k]));
    scrollTo({ top: keep * maxScroll(), behavior: 'auto' });
  }
  applyPrefs(loadPrefs());
  selects.forEach((sel) => {
    const key = sel.dataset.readerPref as keyof Prefs;
    sel.addEventListener('change', () => {
      const p = { ...loadPrefs(), [key]: sel.value };
      localStorage.setItem(PREF_KEY, JSON.stringify(p));
      applyPrefs(p);
      playSound('move');
    });
  });
  root.querySelector('[data-reader-settings-open]')!.addEventListener('click', () => {
    const p = loadPrefs();
    selects.forEach((sel) => (sel.value = p[sel.dataset.readerPref as keyof Prefs]));
    playSound('select');
    dialog.showModal();
  });
  dialog.querySelector('[data-panel-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => playSound('back'));

  /* ---------- Tombol di akhir bab (gaya menu utama) ---------- */
  let index = Math.max(0, items.findIndex((el) => el.dataset.active === 'true'));
  function setActive(i: number, focus: boolean) {
    index = (i + items.length) % items.length;
    items.forEach((el, n) => {
      el.dataset.active = String(n === index);
      el.tabIndex = n === index ? 0 : -1;
    });
    if (focus) items[index].focus({ preventScroll: true });
  }
  items.forEach((el, n) => {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || n === index) return;
      setActive(n, true);
      playSound('move');
    });
    el.addEventListener('focus', () => n !== index && setActive(n, false));
  });
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(index + 1, true); playSound('move'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(index - 1, true); playSound('move'); }
  });
  // spektrum hanya digambar saat tombol-tombol ini terlihat (hemat baterai selama membaca)
  const io = new IntersectionObserver(([entry]) => {
    navWrap.dataset.state = entry.isIntersecting ? 'menu' : 'idle';
  });
  io.observe(navWrap);
  signal.addEventListener('abort', () => io.disconnect());
  startMenuWave(nav, wave);

  /* ---------- Keyboard ---------- */
  addEventListener('keydown', (e) => {
    if (root.dataset.state !== 'menu' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (document.querySelector('dialog[open]')) return; // Esc sedang dipakai menutup panel
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); playSound('back'); leave(tocHref); }
    else if (e.key === 'ArrowLeft' && linkPrev) { e.preventDefault(); playSound('select'); leave(linkPrev.href); }
    else if (e.key === 'ArrowRight' && linkNext) { e.preventDefault(); playSound('select'); leave(linkNext.href); }
  }, { signal });

}
