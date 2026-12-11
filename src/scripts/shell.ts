import { tandaiDibaca } from './progress';

export function initShell() {
  const root = document.documentElement;
  document.querySelector('.theme-toggle')?.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('mantuba:tema', next); } catch { /* abaikan */ }
  });

  const btn = document.querySelector<HTMLButtonElement>('.menu-toggle');
  const menu = document.getElementById('nav-mobile');
  if (btn && menu) {
    const set = (open: boolean) => {
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
      menu.hidden = !open;
    };
    btn.addEventListener('click', () => set(menu.hidden));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
  }

  const notice = document.getElementById('notice');
  try { if (notice && sessionStorage.getItem('mantuba:notice') === 'tutup') notice.remove(); } catch { /* abaikan */ }
  notice?.querySelector('.notice-close')?.addEventListener('click', () => {
    notice.remove();
    try { sessionStorage.setItem('mantuba:notice', 'tutup'); } catch { /* abaikan */ }
  });

  tandaiDibaca();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
}
