// Popup donasi: muncul sekali per beberapa hari, setelah pembaca cukup lama/jauh menggulir.
const KUNCI = 'mantuba:donasi-tutup';

export function initDonasi() {
  const pop = document.getElementById('donasi-pop');
  const dialog = document.getElementById('donasi') as HTMLDialogElement | null;
  if (!dialog) return;

  const buka = () => {
    sembunyi(false);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  };
  document.querySelectorAll('[data-donasi-buka]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); buka(); }));
  if (location.hash === '#donasi') buka();
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  dialog.querySelectorAll<HTMLButtonElement>('[data-salin]').forEach((b) =>
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.salin ?? ''); b.textContent = 'Tersalin ✓'; }
      catch { b.textContent = 'Salin manual'; }
      setTimeout(() => (b.textContent = 'Salin'), 2000);
    }),
  );

  if (!pop) return;
  const jedaHari = Number(pop.dataset.jeda ?? 3);
  const delay = Math.max(0, Number(pop.dataset.delay ?? 25)) * 1000;
  let ditutup = 0;
  try { ditutup = Number(localStorage.getItem(KUNCI) ?? 0); } catch { /* abaikan */ }
  if (Date.now() - ditutup < jedaHari * 864e5) return;

  function sembunyi(simpan: boolean) {
    if (!pop) return;
    pop.classList.remove('is-on');
    setTimeout(() => (pop.hidden = true), 250);
    if (simpan) { try { localStorage.setItem(KUNCI, String(Date.now())); } catch { /* abaikan */ } }
  }
  pop.querySelectorAll('[data-donasi-tutup]').forEach((b) => b.addEventListener('click', () => sembunyi(true)));
  pop.querySelector('[data-donasi-buka]')?.addEventListener('click', () => { try { localStorage.setItem(KUNCI, String(Date.now())); } catch { /* abaikan */ } });

  let tampil = false;
  const show = () => {
    if (tampil) return;
    tampil = true;
    pop.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add('is-on')));
    removeEventListener('scroll', onScroll);
  };
  // Di halaman buku: muncul setelah ringkasan dibaca ±60%. Di halaman lain: setelah jeda waktu atau gulir separuh halaman.
  const teks = document.getElementById('ringkasan');
  const onScroll = () => {
    if (teks) {
      const r = teks.getBoundingClientRect();
      if (innerHeight - r.top > r.height * 0.6) show();
    } else if (scrollY + innerHeight > document.documentElement.scrollHeight * 0.55 && performance.now() > 8000) show();
  };
  addEventListener('scroll', onScroll, { passive: true });
  if (!teks) setTimeout(show, delay);
}
