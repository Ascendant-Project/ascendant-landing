/**
 * Halaman "Mulai Membaca": ← → ganti volume, ↑ ↓ pilih bab, Enter buka, Esc kembali.
 * Hover/fokus/suara/musik sama seperti menu utama (lihat title-screen.ts).
 */
import { playSound } from './sound';
import { isMusicEnabled, setMusicEnabled, startMusic, startMusicOnLoad } from './music';
import { go, pageSignal } from './page';
import { applyLang, tr } from './i18n';

const VOL_KEY = 'ascendant:volume';
export const LAST_KEY = 'ascendant:last-chapter';

export function initReadScreen(stage: HTMLElement) {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const signal = pageSignal();
  const scroller = stage.querySelector<HTMLElement>('[data-chapters]')!;
  const lists = [...stage.querySelectorAll<HTMLElement>('[data-vol-list]')];
  const heads = [...stage.querySelectorAll<HTMLElement>('[data-vol-head]')];
  const dots = [...stage.querySelectorAll<HTMLElement>('[data-vol-dot]')];
  const arrows = [...stage.querySelectorAll<HTMLButtonElement>('[data-vol-step]')];
  const status = stage.querySelector<HTMLElement>('[data-status]')!;
  const musicBtn = stage.querySelector<HTMLButtonElement>('[data-music-toggle]')!;
  const back = stage.querySelector<HTMLAnchorElement>('[data-read-back]')!;

  let vol = 0;
  let index = 0;
  let items: HTMLElement[] = [];

  applyLang();

  /* ---------- Musik latar ---------- */
  const syncMusicBtn = () => musicBtn.setAttribute('aria-pressed', String(isMusicEnabled()));
  syncMusicBtn();
  musicBtn.addEventListener('click', () => {
    setMusicEnabled(!isMusicEnabled());
    syncMusicBtn();
  });

  /* ---------- Volume ---------- */
  function showVolume(v: number, focus: boolean) {
    vol = Math.max(0, Math.min(lists.length - 1, v));
    localStorage.setItem(VOL_KEY, String(vol));
    lists.forEach((l, i) => (l.hidden = i !== vol));
    heads.forEach((h, i) => (h.hidden = i !== vol));
    dots.forEach((d, i) => (d.dataset.active = String(i === vol)));
    arrows.forEach((a) => {
      const step = Number(a.dataset.volStep);
      const off = vol + step < 0 || vol + step >= lists.length;
      a.disabled = off;
      a.style.visibility = lists.length < 2 ? 'hidden' : '';
    });
    // item lama di volume lain tidak boleh tetap "aktif" (indikator spektrum mencari item aktif)
    stage.querySelectorAll<HTMLElement>('.chapter-item').forEach((el) => {
      el.dataset.active = 'false';
      el.tabIndex = -1;
    });
    items = [...lists[vol].querySelectorAll<HTMLElement>('[role="menuitem"]')];
    status.textContent = '';
    scroller.scrollTop = 0;
    setActive(0, focus);
  }

  function stepVolume(delta: number) {
    const next = vol + delta;
    if (next < 0 || next >= lists.length) return;
    showVolume(next, true);
    playSound('move');
  }

  arrows.forEach((a) => a.addEventListener('click', () => stepVolume(Number(a.dataset.volStep))));

  /* ---------- Bab ---------- */
  function setActive(i: number, focus: boolean) {
    if (!items.length) return;
    index = (i + items.length) % items.length;
    items.forEach((el, n) => {
      const on = n === index;
      el.dataset.active = String(on);
      el.tabIndex = on ? 0 : -1; // roving tabindex
    });
    if (focus) {
      items[index].focus({ preventScroll: true });
      items[index].scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  function move(delta: number) {
    setActive(index + delta, true);
    playSound('move');
  }

  /** Tirai gelap + musik memudar, lalu pindah halaman (sama seperti dari menu utama). */
  function leave(href: string) {
    stage.dataset.state = 'leaving'; // tirai gelap; musik tetap berputar ke halaman berikutnya
    setTimeout(() => go(href), reduced() ? 0 : 750);
  }

  lists.forEach((list) => {
    list.querySelectorAll<HTMLElement>('[role="menuitem"]').forEach((el) => {
      el.addEventListener('pointerenter', (e) => {
        const n = items.indexOf(el);
        if (e.pointerType !== 'mouse' || n < 0 || n === index) return;
        setActive(n, true);
        playSound('move');
      });
      el.addEventListener('focus', () => {
        const n = items.indexOf(el);
        if (n >= 0 && n !== index) setActive(n, false);
      });
      el.addEventListener('click', (e) => {
        const n = items.indexOf(el);
        if (n >= 0) setActive(n, false);
        playSound('select');
        if ('soon' in el.dataset) {
          // judul belum ada → pakai "Phase N"
          const title = el.querySelector('.chapter-title')?.textContent?.trim() || el.querySelector('.chapter-no')?.textContent?.trim() || '';
          status.textContent = `${title} — ${tr('comingSoon')}`;
          return;
        }
        e.preventDefault();
        status.textContent = '';
        leave((el as HTMLAnchorElement).href);
      });
    });
  });

  /* ---------- Kembali ---------- */
  function goBack() {
    if (stage.dataset.state !== 'menu') return;
    playSound('back');
    leave(back.href);
  }
  back.addEventListener('click', (e) => {
    e.preventDefault();
    goBack();
  });

  /* ---------- Keyboard ---------- */
  window.addEventListener('keydown', (e) => {
    if (stage.dataset.state !== 'menu' || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' && !e.repeat) { e.preventDefault(); goBack(); return; }
    // tombol musik / panah volume yang sedang difokus tetap bisa dipakai dengan Enter/Spasi
    const inList = scroller.contains(document.activeElement);
    if (k === 'arrowdown' || k === 's') { e.preventDefault(); move(1); }
    else if (k === 'arrowup' || k === 'w') { e.preventDefault(); move(-1); }
    else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); stepVolume(-1); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); stepVolume(1); }
    else if (k === 'home') { e.preventDefault(); setActive(0, true); playSound('move'); }
    else if (k === 'end') { e.preventDefault(); setActive(items.length - 1, true); playSound('move'); }
    else if (k === ' ' && inList) { e.preventDefault(); items[index]?.click(); }
    else if (k === 'enter' && !inList && document.activeElement === document.body) {
      e.preventDefault();
      items[index]?.click();
    }
    // Enter di item bab ditangani bawaan oleh <a>/<button> → memicu click.
  }, { signal });

  // Kembali ke halaman ini via tombol Back browser (bfcache): angkat tirai lagi.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && stage.dataset.state === 'leaving') {
      stage.dataset.state = 'menu';
      startMusic();
    }
  }, { signal });

  // Bab terakhir yang dibaca (disimpan oleh halaman pembaca): tandai & langsung pilih.
  const lastId = localStorage.getItem(LAST_KEY);
  const lastEl = lastId ? stage.querySelector<HTMLElement>(`[data-chapter-id="${CSS.escape(lastId)}"]`) : null;
  if (lastEl) {
    lastEl.dataset.last = '';
    lastEl.title = tr('reader.lastRead');
    const v = lists.findIndex((l) => l.contains(lastEl));
    showVolume(v, false);
    setActive(items.indexOf(lastEl), false);
    // gulir daftarnya saja (scrollIntoView ikut menggeser seluruh halaman)
    const gap = lastEl.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop += gap - (scroller.clientHeight - lastEl.offsetHeight) / 2;
  } else {
    const saved = Number(localStorage.getItem(VOL_KEY));
    showVolume(Number.isInteger(saved) ? saved : 0, false);
  }
  // fokus ke bab pertama setelah isi halaman mulai tampil
  setTimeout(() => {
    if (!document.activeElement || document.activeElement === document.body) setActive(index, true);
  }, reduced() ? 0 : 600);

  startMusicOnLoad();
}
