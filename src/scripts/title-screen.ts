import { playSound } from './sound';
import { isMusicEnabled, setMusicEnabled, startMusic, startMusicOnLoad } from './music';
import { go, pageSignal } from './page';
import { setBackgroundPaused } from './background';
import { startLoader } from './loader';
import { applyLang, tr } from './i18n';
import { initWriterLink } from './writer-link';
import type { StringKey } from '../i18n/strings';

type State = 'splash' | 'menu' | 'leaving';

export function initTitleScreen(stage: HTMLElement) {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const signal = pageSignal();
  const prompt = stage.querySelector<HTMLButtonElement>('[data-splash-prompt]')!;
  const menu = stage.querySelector<HTMLElement>('[data-menu]')!;
  const items = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const status = stage.querySelector<HTMLElement>('[data-status]')!;
  const musicBtn = stage.querySelector<HTMLButtonElement>('[data-music-toggle]')!;
  let index = 0;
  const screen = stage.querySelector<HTMLElement>('[data-loader]');
  const loading = () => !!screen && !screen.dataset.done;
  let lockUntil = performance.now() + 300; // cegah tekanan tombol yang sama langsung berpindah layar lagi

  // Datang dari halaman lain lewat "/#menu" (mis. tombol Kembali di halaman baca): langsung ke menu.
  if (location.hash === '#menu') {
    stage.dataset.state = 'menu';
    history.replaceState(null, '', location.pathname + location.search);
  }

  applyLang();
  initWriterLink(signal); // pintu rahasia ke Ascendant Writer (hanya dev)

  const getState = () => stage.dataset.state as State;
  function setState(s: State) {
    stage.dataset.state = s;
    prompt.inert = s !== 'splash';
    menu.inert = s !== 'menu';
  }

  /* ---------- Musik latar ---------- */
  const syncMusicBtn = () => musicBtn.setAttribute('aria-pressed', String(isMusicEnabled()));
  syncMusicBtn();
  musicBtn.addEventListener('click', () => {
    setMusicEnabled(!isMusicEnabled());
    syncMusicBtn();
  });
  setState(getState());

  /* ---------- Layar pembuka ---------- */
  function openMenu() {
    if (getState() !== 'splash' || performance.now() < lockUntil) return;
    if (loading()) return;
    setState('menu');
    lockUntil = performance.now() + 300;
    playSound('select');
    startMusic(); // gestur pengguna → browser mengizinkan audio
    window.removeEventListener('keydown', onSplashKey);
    window.removeEventListener('pointerdown', onSplashPointer);
    // Fokus ke item menu (terakhir dipilih) setelah menu mulai terlihat.
    setTimeout(() => {
      if (getState() === 'menu') setActive(index, true);
    }, reduced() ? 0 : 900);
  }

  /** Esc di menu utama → kembali ke layar pembuka ("Tekan tombol apa pun"). */
  function backToSplash() {
    if (getState() !== 'menu' || performance.now() < lockUntil || loading()) return;
    if (document.querySelector('dialog[open]')) return; // Esc sedang dipakai menutup panel
    setState('splash');
    setBackgroundPaused(false); // kembali ke layar judul: latar bergerak lagi
    stage.dataset.returned = 'true'; // tampilkan ajakan lebih cepat daripada saat pertama dibuka
    lockUntil = performance.now() + 400;
    playSound('back');
    status.textContent = '';
    prompt.focus({ preventScroll: true });
    // pasang setelah event Esc ini selesai, supaya Esc yang sama tidak langsung membuka menu lagi
    setTimeout(() => {
      window.addEventListener('keydown', onSplashKey, { signal });
      window.addEventListener('pointerdown', onSplashPointer, { signal });
    }, 0);
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.repeat) backToSplash();
  }, { signal });
  const onSplashKey = (e: KeyboardEvent) => {
    if (document.activeElement === musicBtn) return; // biarkan tombol musik dipakai di layar pembuka
    if (e.repeat || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault(); // cegah Enter/Spasi ikut "mengklik" sesuatu
    openMenu();
  };
  const onSplashPointer = (e: PointerEvent) => {
    if (musicBtn.contains(e.target as Node)) return;
    if (e.button > 0) return;
    openMenu();
  };
  if (getState() === 'splash') {
    window.addEventListener('keydown', onSplashKey, { signal });
    window.addEventListener('pointerdown', onSplashPointer, { signal });
  }
  prompt.addEventListener('click', openMenu);

  /* ---------- Menu ---------- */
  function setActive(i: number, focus: boolean) {
    index = (i + items.length) % items.length;
    items.forEach((el, n) => {
      const on = n === index;
      el.dataset.active = String(on);
      el.tabIndex = on ? 0 : -1; // roving tabindex
    });
    if (focus) items[index].focus({ preventScroll: true });
  }

  function move(delta: number) {
    setActive(index + delta, true);
    playSound('move');
  }

  menu.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowdown' || k === 's') { e.preventDefault(); move(1); }
    else if (k === 'arrowup' || k === 'w') { e.preventDefault(); move(-1); }
    else if (k === 'home') { e.preventDefault(); setActive(0, true); playSound('move'); }
    else if (k === 'end') { e.preventDefault(); setActive(items.length - 1, true); playSound('move'); }
    else if (k === ' ' ) { e.preventDefault(); items[index].click(); }
    // Enter ditangani secara bawaan oleh <a>/<button> → memicu event click.
  });

  items.forEach((el, n) => {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || n === index) return;
      setActive(n, true);
      playSound('move');
    });
    el.addEventListener('focus', () => {
      if (n !== index) setActive(n, false);
    });
    el.addEventListener('click', (e) => {
      if (loading()) return e.preventDefault();
      setActive(n, false);
      const action = el.dataset.action;
      if (action === 'read') {
        e.preventDefault();
        const href = (el as HTMLAnchorElement).href;
        playSound('select');
        setBackgroundPaused(true);
        setState('leaving'); // tirai gelap; musik tetap berputar ke halaman berikutnya
        setTimeout(() => go(href), reduced() ? 0 : 750);
        return;
      }
      if (action === 'wattpad') { playSound('select'); return; } // tautan luar: biarkan <a> membuka tab baru
      playSound('select');
      // Dunia, Tokoh, Penulis: loading dulu, lalu latar dijeda (musik tetap jalan)
      if (action !== 'pengaturan' && screen && document.documentElement.dataset.webgl) {
        status.textContent = '';
        startLoader(screen, () => {
          setBackgroundPaused(true);
          status.textContent = `${tr(el.dataset.labelKey as StringKey)} — ${tr('comingSoon')}`;
        }).set(1);
        return;
      }
      stage.dispatchEvent(new CustomEvent('ascendant:open-panel', { detail: { panel: action }, bubbles: true }));
      // Panel yang belum dibuat: umumkan "segera hadir".
      if (!document.querySelector(`[data-panel="${action}"]`)) {
        const label = tr(el.dataset.labelKey as StringKey);
        status.textContent = `${label} — ${tr('comingSoon')}`;
      } else {
        status.textContent = '';
      }
    });
  });

  // Panel ditutup → kembalikan fokus ke item menu yang membukanya.
  document.addEventListener('ascendant:panel-closed', () => {
    if (getState() === 'menu') setActive(index, true);
  }, { signal });

  // Kembali dari halaman baca via tombol Back browser (bfcache): pulihkan menu.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && getState() === 'leaving') {
      setState('menu');
      startMusic();
    }
  }, { signal });

  if (getState() === 'menu') setActive(0, true);

  // Musik latar sejak halaman dimuat (atau pada interaksi pertama bila diblokir browser).
  startMusicOnLoad();
}
