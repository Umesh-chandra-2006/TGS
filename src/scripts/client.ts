// Site-wide behaviour. Kept tiny: theme toggle, analytics, search shortcut, offline app.

const root = document.documentElement;

document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    // Switch every colour in the same frame (only the toggle icon animates), so chips and
    // cards don't fade at different speeds while the page background flips instantly.
    root.classList.add('theme-switching');
    root.dataset.theme = next;
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0b0d18' : '#f6f5f0');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    try {
      localStorage.setItem('tgs-theme', next);
    } catch {}
  });
});

// Analytics (privacy-safe, cookie-free): see ./analytics.ts for what is and is not sent.
import { track } from './analytics';

// Offline support and "install app" (production builds only; see public/sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator && !location.pathname.startsWith('/admin')) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let installEvent: InstallEvent | null = null;
const installBtns = () => document.querySelectorAll<HTMLButtonElement>('[data-install]');
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e as InstallEvent;
  installBtns().forEach((b) => (b.hidden = false));
});
document.addEventListener('click', async (e) => {
  if (!(e.target as Element).closest('[data-install]') || !installEvent) return;
  const ev = installEvent;
  installEvent = null;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  track('install', outcome);
  installBtns().forEach((b) => (b.hidden = true));
});
addEventListener('appinstalled', () => installBtns().forEach((b) => (b.hidden = true)));

// Press "/" anywhere to jump to search.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t.closest('input, textarea, select, [contenteditable]')) return;
  const box = document.querySelector<HTMLInputElement>('[data-search-input]');
  e.preventDefault();
  if (box) box.focus();
  else location.href = '/search/';
});
