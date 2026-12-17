// Site-wide behaviour. Kept tiny: theme toggle, file-open counting, search shortcut.

const root = document.documentElement;

document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    // Switch every colour in the same frame (only the toggle icon animates), so chips and
    // cards don't fade at different speeds while the page background flips instantly.
    root.classList.add('theme-switching');
    root.dataset.theme = next;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    try {
      localStorage.setItem('tgs-theme', next);
    } catch {}
  });
});

// Aggregate, anonymous counts (F9). Only the resource id and the action are sent:
// no cookies, no identifiers. Disabled unless PUBLIC_API_BASE_URL is set.
const api = (import.meta.env.PUBLIC_API_BASE_URL || '').replace(/\/$/, '');
document.addEventListener('click', (e) => {
  const el = (e.target as Element | null)?.closest<HTMLElement>('[data-track]');
  if (!el || !api) return;
  const body = JSON.stringify({ id: el.dataset.resource ?? el.dataset.track, action: el.dataset.track });
  try {
    navigator.sendBeacon(`${api}/api/hit`, new Blob([body], { type: 'application/json' }));
  } catch {}
});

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
