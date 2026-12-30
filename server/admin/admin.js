// Panel admin Mantuba — vanilla JS, tanpa dependensi. Rute berbasis hash (#/buku, #/donasi, …).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const app = $('#app');

const state = { me: null, topik: [], jenjang: ['AB1', 'AB2', 'AB3'], buku: [], dirty: false, build: null };

// ——— API ———
async function api(path, { method = 'GET', body, raw, headers = {} } = {}) {
  const opt = { method, headers: { 'X-Mantuba': '1', ...headers }, credentials: 'same-origin' };
  if (raw) opt.body = raw;
  else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(`/api/admin${path}`, opt);
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { state.me = null; renderLogin(); throw new Error(data.error?.message || 'Sesi habis.'); }
  if (!r.ok) throw new Error(data.error?.message || `Gagal (${r.status})`);
  return data;
}

let toastT;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = `toast${err ? ' err' : ''}`; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), err ? 6000 : 3000);
}
async function aman(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); return undefined; }
}

// ——— Login ———
async function renderLogin(msg = '') {
  const cfg = await fetch('/api/admin/config').then((r) => r.json()).catch(() => ({}));
  app.innerHTML = `
    <div class="login"><div class="card">
      <img src="/images/logo-mantuba.png" alt="Mantuba" width="640" height="150">
      <h1 style="text-align:center;font-size:1.2rem">Masuk ke panel admin</h1>
      ${cfg.perlu_setup ? `<p class="warn-box">Belum ada akun admin. Buat lewat terminal server:<br><code>npm run admin -- tambah email@contoh.com "Nama" admin</code></p>` : ''}
      ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
      <form id="f-login">
        <label class="f">Email<input type="email" name="email" autocomplete="username" required></label>
        <label class="f">Kata sandi<input type="password" name="password" autocomplete="current-password" required></label>
        <button class="btn btn-primary" type="submit">Masuk</button>
      </form>
      ${cfg.google_client_id ? `<div class="or">atau</div><div id="g-btn" style="display:flex;justify-content:center"></div>` : ''}
      <p class="small muted" style="margin-top:1.25rem;text-align:center"><a href="/">← Kembali ke situs</a></p>
    </div></div>`;
  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api('/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } });
      start();
    } catch (err) { renderLogin(err.message); }
  });
  if (cfg.google_client_id) {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      google.accounts.id.initialize({
        client_id: cfg.google_client_id,
        callback: async ({ credential }) => {
          try { await api('/login/google', { method: 'POST', body: { credential } }); start(); } catch (err) { renderLogin(err.message); }
        },
      });
      google.accounts.id.renderButton($('#g-btn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'id' });
    };
    document.head.append(s);
  }
}

// ——— Kerangka ———
const MENU = [
  { href: '#/', label: 'Dasbor', icon: '◎' },
  { href: '#/buku', label: 'Buku & Ringkasan', icon: '▤', count: () => state.buku.length },
  { href: '#/review', label: 'Menunggu review', icon: '✓', count: () => state.buku.filter((b) => b.tahap === 'review' && b.status !== 'tersedia').length },
  { href: '#/urutan', label: 'Urutan kurikulum', icon: '⇅' },
  { href: '#/media', label: 'Media & sampul', icon: '▣' },
  { sep: 'Situs' },
  { href: '#/donasi', label: 'Donasi', icon: '♥', admin: true },
  { href: '#/pengaturan', label: 'Pengaturan situs', icon: '⚙', admin: true },
  { href: '#/pengguna', label: 'Pengguna', icon: '☺', admin: true },
  { href: '#/akun', label: 'Akun saya', icon: '◐' },
];

function shell(title, inner, actions = '') {
  const cur = location.hash.split('?')[0] || '#/';
  const isAdmin = state.me.peran === 'admin';
  const aktif = (h) => (h === '#/' ? cur === '#/' || cur === '#' : cur === h || cur.startsWith(h + '/'));
  app.innerHTML = `
  <div class="shell">
    <aside class="side" id="side">
      <a class="logo" href="#/"><img src="/images/emblem.png" alt=""><span>Mantuba<small>Panel admin</small></span></a>
      <nav aria-label="Menu admin">
        ${MENU.filter((m) => !m.admin || isAdmin).map((m) => m.sep ? `<div class="sep">${m.sep}</div>` :
          `<a href="${m.href}" ${aktif(m.href) ? 'aria-current="page"' : ''}><span aria-hidden="true">${m.icon}</span>${m.label}${m.count ? `<span class="count">${m.count()}</span>` : ''}</a>`).join('')}
      </nav>
      <div class="me"><b>${esc(state.me.nama || state.me.email)}</b>${esc(state.me.peran)} · <a href="#" id="logout" style="color:#ffd27a">Keluar</a></div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu-btn" id="menu-btn" aria-label="Buka menu">☰</button>
        <span class="title">${esc(title)}</span>
        <span id="build-pill"></span>
        <a class="btn btn-sm" href="/" target="_blank" rel="noopener">Lihat situs ↗</a>
        ${actions}
      </header>
      <div class="content">${inner}</div>
    </div>
  </div>`;
  $('#logout').addEventListener('click', async (e) => { e.preventDefault(); await api('/logout', { method: 'POST' }); state.me = null; renderLogin(); });
  $('#menu-btn').addEventListener('click', () => $('#side').classList.toggle('open'));
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) $('#side').classList.remove('open'); });
  renderBuildPill();
}

// ——— Status build (situs dibangun ulang otomatis setelah simpan) ———
let buildPoll;
function renderBuildPill() {
  const el = $('#build-pill'); if (!el) return;
  const b = state.build;
  if (!b) { el.innerHTML = ''; return; }
  if (b.state === 'building' || b.antre) el.innerHTML = `<span class="pill jalan"><span class="dot"></span>Memperbarui situs…</span>`;
  else if (b.terakhir?.ok === false) el.innerHTML = `<a class="pill gagal" href="#/pengaturan?log=1"><span class="dot"></span>Pembaruan gagal</a>`;
  else if (b.terakhir?.ok) el.innerHTML = `<span class="pill terbit" title="Diperbarui ${new Date(b.terakhir.at).toLocaleString('id-ID')}"><span class="dot"></span>Situs terbaru</span>`;
  else el.innerHTML = '';
}
async function pollBuild(fast = false) {
  clearTimeout(buildPoll);
  try { state.build = await api('/build'); } catch { return; }
  renderBuildPill();
  const jalan = state.build.state === 'building' || state.build.antre;
  if (jalan || fast) buildPoll = setTimeout(() => pollBuild(false), jalan ? 1500 : 2000);
}

// ——— Util ———
const STATUS_PILL = (b) => b.status === 'tersedia' ? '<span class="pill terbit">Terbit</span>'
  : b.tahap === 'review' ? '<span class="pill review">Review</span>' : '<span class="pill draf">Draf</span>';
const tgl = (iso) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
async function muatBuku() { state.buku = (await api('/buku')).buku; }

function mdKeHtml(md) {
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let list = null; let para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of String(md).split('\n')) {
    let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = /^(#{2,4})\s+(.*)/.exec(line))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = /^>\s?(.*)/.exec(line))) { flush(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if ((m = /^\s*[-*]\s+(.*)/.exec(line)) || (m = /^\s*\d+[.)]\s+(.*)/.exec(line))) {
      const t = /^\s*\d/.test(line) ? 'ol' : 'ul';
      if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
      if (list !== t) { if (list) out.push(`</${list}>`); out.push(`<${t}>`); list = t; }
      out.push(`<li>${inline(m[1])}</li>`); continue;
    }
    if (/^---+$/.test(line.trim())) { flush(); out.push('<hr>'); continue; }
    if (list) { out.push(`</${list}>`); list = null; }
    para.push(line.trim());
  }
  flush();
  return out.join('\n') || '<p class="muted">Belum ada isi.</p>';
}

// ——— Dasbor ———
async function viewDasbor() {
  await muatBuku();
  const site = state.me.peran === 'admin' ? await api('/pengaturan').catch(() => null) : null;
  const b = state.buku;
  const n = { semua: b.length, terbit: b.filter((x) => x.status === 'tersedia').length, review: b.filter((x) => x.tahap === 'review' && x.status !== 'tersedia').length };
  n.draf = n.semua - n.terbit - n.review;
  const reviewList = b.filter((x) => x.tahap === 'review' && x.status !== 'tersedia');
  const baru = [...b].sort((x, y) => y.diubah.localeCompare(x.diubah)).slice(0, 6);
  const per = state.jenjang.map((j) => { const l = b.filter((x) => x.jenjang === j); return { j, total: l.length, terbit: l.filter((x) => x.status === 'tersedia').length }; });
  const cek = site ? [
    [site.daftar_disahkan, 'Daftar buku sudah disahkan (banner "Versi pratinjau" hilang)', '#/pengaturan'],
    [n.terbit >= 2, `Minimal 2 ringkasan terbit (sekarang ${n.terbit})`, '#/buku'],
    [Boolean(site.lapor_whatsapp || site.lapor_formulir || site.email_kontak), 'Kontak pelaporan diisi', '#/pengaturan'],
    [Boolean(site.donasi?.aktif), 'Popup donasi aktif', '#/donasi'],
  ] : [];
  shell('Dasbor', `
    <div class="grid g4" style="margin-bottom:1rem">
      <a class="stat" href="#/buku"><b>${n.semua}</b><span>judul di kurikulum</span></a>
      <a class="stat" style="--c:#0f8a6c" href="#/buku?status=terbit"><b>${n.terbit}</b><span>ringkasan terbit</span></a>
      <a class="stat" style="--c:#1f6fd1" href="#/review"><b>${n.review}</b><span>menunggu review</span></a>
      <a class="stat" style="--c:#c27803" href="#/buku?status=draf"><b>${n.draf}</b><span>masih draf / segera</span></a>
    </div>
    <div class="grid g2">
      <section class="card">
        <h2>Mulai mengisi</h2>
        <p class="hint">Alur: tulis ringkasan → <b>Kirim ke review</b> → admin memeriksa → <b>Terbitkan</b>. Situs diperbarui otomatis ±10 detik setelah disimpan.</p>
        <div class="row"><a class="btn btn-primary" href="#/buku/baru">+ Tambah buku</a><a class="btn" href="#/buku">Isi ringkasan buku yang ada</a><a class="btn" href="#/media">Unggah sampul</a></div>
        <h3 style="margin-top:1.25rem">Per jenjang</h3>
        ${per.map((p) => `<div class="row spread small" style="margin-bottom:.35rem"><span class="lv lv-${p.j}">${p.j}</span><span class="muted">${p.terbit} / ${p.total} terbit</span></div>
          <div style="height:6px;background:var(--sunk);border-radius:9px;margin-bottom:.6rem"><div style="height:100%;width:${p.total ? (p.terbit / p.total) * 100 : 0}%;background:currentColor;border-radius:9px" class="lv-${p.j}"></div></div>`).join('')}
      </section>
      ${cek.length ? `<section class="card"><h2>Siap rilis?</h2><ul class="checklist">${cek.map(([ok, t, h]) => `<li><span class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '!'}</span><a href="${h}" style="color:inherit">${esc(t)}</a></li>`).join('')}</ul></section>` : ''}
      <section class="card">
        <h2>Menunggu review <span class="pill review">${reviewList.length}</span></h2>
        ${reviewList.length ? `<ul class="checklist">${reviewList.map((x) => `<li><span class="lv lv-${x.jenjang}">${x.jenjang}</span><a href="#/buku/${x.id}">${esc(x.judul)}</a></li>`).join('')}</ul>` : '<p class="muted small">Tidak ada ringkasan yang menunggu.</p>'}
      </section>
      <section class="card">
        <h2>Terakhir diubah</h2>
        <ul class="checklist">${baru.map((x) => `<li>${STATUS_PILL(x)}<a href="#/buku/${x.id}">${esc(x.judul)}</a><span class="muted small" style="margin-left:auto">${tgl(x.diubah)}</span></li>`).join('')}</ul>
      </section>
    </div>`);
}

// ——— Daftar buku ———
async function viewBuku(hanyaReview = false) {
  await muatBuku();
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  shell(hanyaReview ? 'Menunggu review' : 'Buku & Ringkasan', `
    <div class="filters">
      <input type="search" id="q" placeholder="Cari judul atau penulis…" value="${esc(q.get('q') || '')}" aria-label="Cari">
      <select id="fj" aria-label="Jenjang"><option value="">Semua jenjang</option>${state.jenjang.map((j) => `<option ${q.get('jenjang') === j ? 'selected' : ''}>${j}</option>`).join('')}</select>
      <select id="fs" aria-label="Status" ${hanyaReview ? 'disabled' : ''}>
        <option value="">Semua status</option>
        ${[['terbit', 'Terbit'], ['review', 'Review'], ['draf', 'Draf']].map(([v, l]) => `<option value="${v}" ${(hanyaReview ? 'review' : q.get('status')) === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <select id="fi" aria-label="Isi"><option value="">Isi: semua</option><option value="kosong">Belum ada ringkasan</option><option value="ada">Sudah ada ringkasan</option></select>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>#</th><th>Judul</th><th class="hide-sm">Jenjang</th><th>Status</th><th class="hide-sm">Isi</th><th class="hide-sm">Diubah</th></tr></thead>
      <tbody id="rows"></tbody>
    </table></div>
    <p class="small muted" id="cnt" style="margin-top:.6rem"></p>`,
  `<a class="btn btn-primary btn-sm" href="#/buku/baru">+ Tambah buku</a>`);
  const draw = () => {
    const s = $('#q').value.trim().toLowerCase(), j = $('#fj').value, st = hanyaReview ? 'review' : $('#fs').value, isi = $('#fi').value;
    const list = state.buku.filter((b) => (!s || `${b.judul} ${b.penulis}`.toLowerCase().includes(s)) && (!j || b.jenjang === j)
      && (!st || (st === 'terbit' ? b.status === 'tersedia' : b.status !== 'tersedia' && b.tahap === st))
      && (!isi || (isi === 'ada') === b.ada_ringkasan));
    $('#rows').innerHTML = list.map((b) => `<tr>
      <td class="muted">${b.urutan}</td>
      <td><a class="judul" href="#/buku/${b.id}">${esc(b.judul)}</a>${b.penulis ? `<div class="small muted">${esc(b.penulis)}</div>` : ''}</td>
      <td class="hide-sm"><span class="lv lv-${b.jenjang}">${b.jenjang}</span>${b.kategori ? ` <span class="small muted">· ${b.kategori}</span>` : ''}</td>
      <td>${STATUS_PILL(b)}${b.rekomendasi ? ' <span class="pill" title="Tampil di rekomendasi beranda">★</span>' : ''}</td>
      <td class="hide-sm small">${b.ada_ringkasan ? `${b.kata.toLocaleString('id-ID')} kata` : '<span class="muted">kosong</span>'}</td>
      <td class="hide-sm small muted">${tgl(b.diubah)}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">Tidak ada buku yang cocok.</td></tr>`;
    $('#cnt').textContent = `${list.length} dari ${state.buku.length} buku`;
  };
  ['#q', '#fj', '#fs', '#fi'].forEach((s) => $(s).addEventListener('input', draw));
  draw();
}

// ——— Editor buku ———
function listEditor(name, items, ph) {
  return `<div class="list-edit" data-list="${name}">
    ${(items.length ? items : ['']).map((v, i) => `<div class="it"><span>${i + 1}.</span><textarea rows="1" placeholder="${esc(ph)}">${esc(v)}</textarea><button type="button" class="icon-btn" data-del aria-label="Hapus baris">×</button></div>`).join('')}
    <div><button type="button" class="btn btn-sm" data-add>+ Tambah baris</button></div></div>`;
}
function bindListEditors(root) {
  $$('[data-list]', root).forEach((box) => {
    const renum = () => $$('.it > span', box).forEach((s, i) => (s.textContent = `${i + 1}.`));
    box.addEventListener('click', (e) => {
      if (e.target.matches('[data-del]')) { e.target.closest('.it').remove(); renum(); markDirty(); }
      if (e.target.matches('[data-add]')) {
        const it = document.createElement('div'); it.className = 'it';
        it.innerHTML = `<span></span><textarea rows="1"></textarea><button type="button" class="icon-btn" data-del aria-label="Hapus baris">×</button>`;
        e.target.parentElement.before(it); renum(); it.querySelector('textarea').focus();
      }
    });
  });
}
const listValue = (name) => $$(`[data-list="${name}"] textarea`).map((t) => t.value.trim()).filter(Boolean);
function markDirty() { state.dirty = true; }

async function viewEditor(id) {
  const baru = id === 'baru';
  const isAdmin = state.me.peran === 'admin';
  const b = baru ? { data: { jenjang: 'AB1', status: 'segera', tahap: 'draf', urutan: 99, kesulitan: 'dasar', topik: [] }, body: '' } : await api(`/buku/${id}`);
  const d = { topik: [], poin_penting: [], pertanyaan_refleksi: [], ...b.data };
  const terbit = d.status === 'tersedia';
  const tahap = terbit ? 3 : d.tahap === 'review' ? 2 : 1;
  const kunci = !isAdmin && terbit;
  const sel = (name, opts, v) => `<select name="${name}">${opts.map(([val, lab]) => `<option value="${esc(val)}" ${String(v ?? '') === val ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
  shell(baru ? 'Tambah buku' : d.judul, `
  <form id="f-buku" autocomplete="off">
    ${kunci ? '<p class="warn-box">Buku ini sudah terbit. Hanya admin yang boleh mengubahnya.</p>' : ''}
    <div class="row spread" style="margin-bottom:1rem">
      <div class="steps-redaksi" aria-label="Tahap redaksi"><span class="${tahap >= 1 ? 'on' : ''}">1 Draf</span><i>→</i><span class="${tahap >= 2 ? 'on' : ''}">2 Review</span><i>→</i><span class="${tahap >= 3 ? 'on' : ''}">3 Terbit</span></div>
      ${!baru ? `<a class="btn btn-sm" href="/buku/${esc(id)}/" target="_blank" rel="noopener">Lihat halaman ↗</a>` : ''}
    </div>
    <section class="card"><h2>1. Identitas buku</h2>
      <div class="grid g2">
        <label class="f" style="grid-column:1/-1">Judul *<input type="text" name="judul" required maxlength="200" value="${esc(d.judul)}"></label>
        <label class="f">Penulis<input type="text" name="penulis" value="${esc(d.penulis)}"></label>
        <label class="f">Penerjemah<input type="text" name="penerjemah" value="${esc(d.penerjemah)}"></label>
        <label class="f">Penerbit<input type="text" name="penerbit" value="${esc(d.penerbit)}"></label>
        <label class="f">Tahun terbit<input type="text" name="tahun" maxlength="20" value="${esc(d.tahun)}"></label>
      </div>
    </section>
    <section class="card"><h2>2. Posisi di kurikulum</h2>
      <div class="grid g4">
        <label class="f">Jenjang${sel('jenjang', state.jenjang.map((j) => [j, j]), d.jenjang)}</label>
        <label class="f">Wajib / tambahan${sel('kategori', [['', 'Belum ditetapkan'], ['wajib', 'Wajib'], ['tambahan', 'Tambahan']], d.kategori)}</label>
        <label class="f">Urutan<input type="number" name="urutan" min="0" max="999" value="${esc(d.urutan ?? 99)}"></label>
        <label class="f">Kesulitan${sel('kesulitan', [['dasar', 'Dasar'], ['menengah', 'Menengah'], ['lanjut', 'Lanjut']], d.kesulitan)}</label>
      </div>
      <p class="f-help" style="margin:1rem 0 .4rem">Topik</p>
      <div class="chips">${state.topik.map((t) => `<label><input type="checkbox" name="topik" value="${esc(t)}" ${d.topik.includes(t) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>
      <label class="check" style="margin-top:1rem"><input type="checkbox" name="rekomendasi" ${d.rekomendasi ? 'checked' : ''}> Tampilkan di "Rekomendasi" beranda</label>
    </section>
    <section class="card"><h2>3. Ringkasan</h2>
      <p class="hint">5–8 bagian dengan judul <b>##</b>, bahasa penyusun sendiri, kutipan pendek dan bersumber. Jangan menempel isi buku/PDF.</p>
      <div class="md-tools" role="toolbar" aria-label="Format teks">
        <button type="button" data-md="h2" title="Judul bagian">H2</button><button type="button" data-md="h3" title="Subjudul">H3</button>
        <button type="button" data-md="b" title="Tebal"><b>B</b></button><button type="button" data-md="i" title="Miring"><i>I</i></button>
        <button type="button" data-md="ul" title="Daftar">• Daftar</button><button type="button" data-md="ol" title="Daftar bernomor">1. Daftar</button>
        <button type="button" data-md="q" title="Kutipan">❝ Kutipan</button><span class="grow"></span>
        <button type="button" id="tg-prev" aria-pressed="false">Pratinjau</button>
      </div>
      <textarea class="md" name="body" id="md" spellcheck="true">${esc(b.body)}</textarea>
      <div class="preview" id="prev" hidden></div>
      <div class="row spread small muted" style="margin-top:.4rem"><span id="wc"></span>
        <label class="row" style="gap:.4rem">Estimasi baca <input type="number" name="estimasi_baca" min="0" max="600" style="width:5.5rem" value="${esc(d.estimasi_baca ?? 0)}"> menit <button type="button" class="btn btn-sm" id="auto-est">Hitung otomatis</button></label></div>
    </section>
    <section class="card"><h2>4. Pendalaman</h2>
      <p class="f-help">Poin penting</p>${listEditor('poin_penting', d.poin_penting, 'Satu gagasan utama per baris')}
      <label class="f" style="margin-top:1rem">Relevansi bagi aktivis<textarea name="relevansi" rows="3">${esc(d.relevansi)}</textarea></label>
      <p class="f-help" style="margin-top:1rem">Pertanyaan refleksi & diskusi halaqah</p>${listEditor('pertanyaan_refleksi', d.pertanyaan_refleksi, 'Pertanyaan untuk diskusi')}
      <label class="f" style="margin-top:1rem">Catatan kritis <small>(opsional)</small><textarea name="catatan_kritis" rows="3">${esc(d.catatan_kritis)}</textarea></label>
    </section>
    <section class="card"><h2>5. Sampul & tautan</h2>
      <div class="row" style="align-items:flex-start;gap:1rem">
        <img class="thumb" id="sampul-img" alt="Pratinjau sampul" ${d.sampul ? `src="${esc(d.sampul)}"` : 'hidden'}>
        <div style="flex:1;min-width:14rem;display:grid;gap:.6rem">
          <input type="hidden" name="sampul" value="${esc(d.sampul)}">
          <div class="row"><button type="button" class="btn btn-sm" id="up-sampul">Unggah sampul</button><button type="button" class="btn btn-sm" id="pick-sampul">Pilih dari Media</button><button type="button" class="btn btn-sm btn-danger" id="rm-sampul" ${d.sampul ? '' : 'hidden'}>Lepas</button></div>
          <label class="check"><input type="checkbox" name="izin_sampul" ${d.izin_sampul ? 'checked' : ''}> Sampul asli sudah diizinkan pemegang hak <small class="muted">(tanpa centang, situs memakai sampul tipografi)</small></label>
          <label class="f">Tautan buku asli (toko/perpustakaan)<input type="url" name="tautan_buku_asli" placeholder="https://…" value="${esc(d.tautan_buku_asli)}"></label>
        </div>
      </div>
      <div id="picker"></div>
    </section>
    <section class="card"><h2>6. Redaksi</h2>
      <div class="grid g4">
        <label class="f">Penyusun ringkasan<input type="text" name="penyusun" value="${esc(d.penyusun)}"></label>
        <label class="f">Editor / pemeriksa<input type="text" name="editor" value="${esc(d.editor)}"></label>
        <label class="f">Tanggal terbit<input type="date" name="tanggal_terbit" value="${esc(d.tanggal_terbit)}"></label>
      </div>
      <p class="f-help" style="margin-top:.6rem">Terbit butuh: isi ringkasan, penyusun, dan editor. Tanggal terbit terisi otomatis bila kosong.</p>
    </section>
    <div class="actionbar">
      <span class="note" id="note">${terbit ? 'Status: terbit' : d.tahap === 'review' ? 'Status: menunggu review admin' : 'Status: draf (tampil "Segera" di situs)'}</span>
      ${!baru && isAdmin ? '<button type="button" class="btn btn-danger" data-aksi="hapus">Hapus</button>' : ''}
      ${!kunci ? `
        ${terbit && isAdmin ? '<button type="button" class="btn" data-aksi="tarik">Tarik dari terbit</button>' : ''}
        ${!terbit ? '<button type="button" class="btn" data-aksi="draf">Simpan draf</button>' : ''}
        ${!terbit && d.tahap !== 'review' ? '<button type="button" class="btn btn-blue" data-aksi="review">Kirim ke review</button>' : ''}
        ${isAdmin ? `<button type="button" class="btn btn-primary" data-aksi="terbit">${terbit ? 'Simpan perubahan' : 'Terbitkan'}</button>` : ''}` : ''}
    </div>
  </form>`, '<a class="btn btn-sm" href="#/buku">← Daftar</a>');

  const f = $('#f-buku');
  const md = $('#md');
  const draftKey = `mantuba-admin:draft:${id}`;
  state.dirty = false;
  f.addEventListener('input', markDirty);
  bindListEditors(f);
  if (kunci) $$('input,select,textarea,button[data-md],#up-sampul,#pick-sampul,#rm-sampul', f).forEach((el) => (el.disabled = true));

  const kata = () => md.value.split(/\s+/).filter(Boolean).length;
  const wc = () => ($('#wc').textContent = `${kata().toLocaleString('id-ID')} kata · ±${Math.max(1, Math.round(kata() / 200))} menit baca`);
  md.addEventListener('input', wc); wc();
  $('#auto-est').addEventListener('click', () => { f.estimasi_baca.value = kata() ? Math.max(1, Math.round(kata() / 200)) : 0; markDirty(); });
  $('#tg-prev').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    $('#prev').innerHTML = mdKeHtml(md.value); $('#prev').hidden = !on; md.hidden = on;
  });
  $$('[data-md]', f).forEach((btn) => btn.addEventListener('click', () => {
    const t = btn.dataset.md, s = md.selectionStart, e = md.selectionEnd, sel = md.value.slice(s, e);
    const lineStart = md.value.lastIndexOf('\n', s - 1) + 1;
    const pre = { h2: '## ', h3: '### ', ul: '- ', ol: '1. ', q: '> ' }[t];
    if (pre) { md.setRangeText(pre, lineStart, lineStart, 'end'); }
    else { const w = t === 'b' ? '**' : '*'; md.setRangeText(`${w}${sel || 'teks'}${w}`, s, e, 'select'); }
    md.focus(); markDirty(); wc();
  }));

  // Simpan otomatis ke perangkat (bukan server) agar tulisan tidak hilang saat koneksi putus.
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (saved && saved.body !== b.body && saved.body.trim() && confirm('Ada tulisan ringkasan yang belum tersimpan di perangkat ini. Pulihkan?')) { md.value = saved.body; wc(); markDirty(); }
    else localStorage.removeItem(draftKey);
  } catch { /* abaikan */ }
  let autosaveT;
  md.addEventListener('input', () => { clearTimeout(autosaveT); autosaveT = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify({ body: md.value, at: Date.now() })); } catch { /* penuh */ } }, 800); });

  // Sampul
  const setSampul = (url) => {
    f.sampul.value = url; const img = $('#sampul-img');
    if (url) { img.src = url; img.hidden = false; } else img.hidden = true;
    $('#rm-sampul').hidden = !url; markDirty();
  };
  $('#rm-sampul').addEventListener('click', () => setSampul(''));
  $('#up-sampul').addEventListener('click', async () => { const r = await pilihDanUnggah(); if (r) setSampul(r.url); });
  $('#pick-sampul').addEventListener('click', async () => {
    const { media } = await api('/media');
    $('#picker').innerHTML = media.length ? `<div class="media-grid pick">${media.map((m) => `<figure data-url="${esc(m.url)}"><img src="${esc(m.url)}" alt="" loading="lazy"><figcaption>${esc(m.nama)}</figcaption></figure>`).join('')}</div>` : '<p class="muted small">Belum ada gambar di Media.</p>';
    $$('#picker figure').forEach((fig) => fig.addEventListener('click', () => { setSampul(fig.dataset.url); $('#picker').innerHTML = ''; }));
  });

  const kumpulkan = () => {
    const fd = new FormData(f);
    const o = {};
    for (const k of ['judul', 'penulis', 'penerjemah', 'penerbit', 'tahun', 'jenjang', 'kategori', 'urutan', 'kesulitan', 'estimasi_baca', 'relevansi', 'catatan_kritis', 'tautan_buku_asli', 'sampul', 'penyusun', 'editor', 'tanggal_terbit']) o[k] = fd.get(k) ?? '';
    o.body = md.value;
    o.topik = fd.getAll('topik');
    o.rekomendasi = f.rekomendasi.checked; o.izin_sampul = f.izin_sampul.checked;
    o.poin_penting = listValue('poin_penting'); o.pertanyaan_refleksi = listValue('pertanyaan_refleksi');
    return o;
  };
  $$('[data-aksi]', f).forEach((btn) => btn.addEventListener('click', async () => {
    const aksi = btn.dataset.aksi;
    if (aksi === 'hapus') {
      if (!confirm(`Hapus "${d.judul}"? Berkas dipindah ke folder sampah di server (bisa dipulihkan admin server).`)) return;
      if (await aman(() => api(`/buku/${id}`, { method: 'DELETE' }), 'Buku dihapus.')) { state.dirty = false; location.hash = '#/buku'; pollBuild(true); }
      return;
    }
    if (!f.reportValidity()) return;
    const o = kumpulkan();
    if (aksi === 'draf') Object.assign(o, { status: 'segera', tahap: 'draf' });
    if (aksi === 'review') Object.assign(o, { status: 'segera', tahap: 'review' });
    if (aksi === 'tarik') { if (!confirm('Tarik dari terbit? Halaman buku akan kembali tampil "Segera".')) return; Object.assign(o, { status: 'segera', tahap: 'review' }); }
    if (aksi === 'terbit') { if (!terbit && !confirm('Terbitkan ringkasan ini? Pastikan sudah diperiksa editor dari buku aslinya.')) return; Object.assign(o, { status: 'tersedia', tahap: 'review' }); }
    btn.disabled = true;
    const pesan = { draf: 'Draf disimpan.', review: 'Dikirim ke review.', tarik: 'Ditarik dari terbit.', terbit: terbit ? 'Perubahan disimpan.' : 'Diterbitkan! Situs sedang diperbarui.' }[aksi];
    const r = await aman(() => (baru ? api('/buku', { method: 'POST', body: o }) : api(`/buku/${id}`, { method: 'PUT', body: o })), pesan);
    btn.disabled = false;
    if (r) {
      state.dirty = false;
      try { localStorage.removeItem(draftKey); } catch { /* abaikan */ }
      pollBuild(true);
      if (baru || r.id !== id) location.hash = `#/buku/${r.id}`; else route();
    }
  }));
}

// ——— Unggah gambar ———
function pilihDanUnggah() {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp';
    inp.onchange = async () => resolve(inp.files[0] ? await unggah(inp.files[0]) : null);
    inp.click();
  });
}
async function unggah(file) {
  if (file.size > 3 * 1024 * 1024) { toast('Maksimal 3 MB per gambar. Kecilkan dulu ukurannya.', true); return null; }
  return aman(() => api('/media', { method: 'POST', raw: file, headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Nama-Berkas': encodeURIComponent(file.name).slice(0, 100) } }), 'Gambar diunggah.');
}

// ——— Urutan kurikulum ———
async function viewUrutan() {
  await muatBuku();
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const j = q.get('jenjang') || 'AB1';
  let list = state.buku.filter((b) => b.jenjang === j);
  shell('Urutan kurikulum', `
    <div class="row" style="margin-bottom:1rem">${state.jenjang.map((x) => `<a class="btn btn-sm ${x === j ? 'btn-primary' : ''}" href="#/urutan?jenjang=${x}">${x}</a>`).join('')}</div>
    <p class="muted small">Urutan ini dipakai di halaman kurikulum dan tombol Sebelumnya/Berikutnya. Geser dengan tombol ↑ ↓, lalu simpan.</p>
    <ol class="order" id="order"></ol>
    <div class="actionbar"><span class="note" id="onote">Belum ada perubahan.</span><button class="btn btn-primary" id="save-order" disabled>Simpan urutan</button></div>`);
  const draw = () => {
    $('#order').innerHTML = list.map((b, i) => `<li class="${b._moved ? 'moved' : ''}"><b>${i + 1}</b><span>${esc(b.judul)} ${STATUS_PILL(b)}</span>
      <span class="row" style="gap:.3rem"><button class="icon-btn" data-up="${i}" aria-label="Naikkan" ${i === 0 ? 'disabled' : ''}>↑</button><button class="icon-btn" data-down="${i}" aria-label="Turunkan" ${i === list.length - 1 ? 'disabled' : ''}>↓</button></span></li>`).join('');
  };
  $('#order').addEventListener('click', (e) => {
    const up = e.target.closest('[data-up]'), down = e.target.closest('[data-down]');
    const i = Number((up || down)?.dataset.up ?? (up || down)?.dataset.down);
    if (!(up || down)) return;
    const k = up ? i - 1 : i + 1;
    [list[i], list[k]] = [list[k], list[i]]; list[k]._moved = true;
    draw(); $('#save-order').disabled = false; $('#onote').textContent = 'Ada perubahan yang belum disimpan.'; markDirty();
  });
  $('#save-order').addEventListener('click', async () => {
    if (await aman(() => api('/urutan', { method: 'POST', body: { jenjang: j, ids: list.map((b) => b.id) } }), 'Urutan disimpan.')) { state.dirty = false; pollBuild(true); viewUrutan(); }
  });
  draw();
}

// ——— Media ———
async function viewMedia() {
  const { media } = await api('/media');
  const isAdmin = state.me.peran === 'admin';
  shell('Media & sampul', `
    <div class="drop" id="drop" tabindex="0" role="button" aria-label="Unggah gambar">
      <b>Seret gambar ke sini atau klik untuk memilih</b><br><span class="small muted">PNG, JPG, atau WEBP, maks. 3 MB. Untuk sampul buku, ukuran 600×900 piksel sudah cukup.</span>
    </div>
    <div class="media-grid">${media.map((m) => `<figure><img src="${esc(m.url)}" alt="" loading="lazy"><figcaption>${esc(m.nama)}<span class="muted">${Math.round(m.ukuran / 1024)} KB</span>
      <span class="row" style="gap:.3rem"><button class="btn btn-sm" data-copy="${esc(m.url)}">Salin URL</button>${isAdmin ? `<button class="btn btn-sm btn-danger" data-rm="${esc(m.nama)}">Hapus</button>` : ''}</span></figcaption></figure>`).join('')}</div>
    ${media.length ? '' : '<p class="empty">Belum ada gambar.</p>'}`);
  const drop = $('#drop');
  const kirim = async (files) => { for (const f of files) await unggah(f); viewMedia(); };
  drop.addEventListener('click', async () => { if (await pilihDanUnggah()) viewMedia(); });
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); kirim([...e.dataTransfer.files]); });
  $$('[data-copy]').forEach((b) => b.addEventListener('click', () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast('URL disalin.'))));
  $$('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(`Hapus ${b.dataset.rm}? Pastikan tidak dipakai sebagai sampul/QRIS.`)) return;
    if (await aman(() => api(`/media/${encodeURIComponent(b.dataset.rm)}`, { method: 'DELETE' }), 'Gambar dihapus.')) viewMedia();
  }));
}

// ——— Donasi ———
async function viewDonasi() {
  const site = await api('/pengaturan');
  const d = { rekening: [], ...site.donasi };
  shell('Donasi', `
  <form id="f-don">
    <section class="card"><h2>Popup donasi</h2>
      <p class="hint">Popup muncul dari bawah layar: di halaman buku setelah ringkasan dibaca ±60%, di halaman lain setelah jeda waktu. Bila pembaca menutupnya, popup tidak muncul lagi selama jeda hari. Ada juga blok donasi di bawah blok "Baca buku aslinya" dan tombol ♥ di header.</p>
      <label class="check"><input type="checkbox" name="aktif" ${d.aktif ? 'checked' : ''}> <b>Aktifkan donasi di situs</b></label>
      <div class="grid g2" style="margin-top:1rem">
        <label class="f">Judul<input type="text" name="judul" maxlength="120" value="${esc(d.judul)}"></label>
        <label class="f">Teks tombol<input type="text" name="tombol" maxlength="40" value="${esc(d.tombol)}"></label>
        <label class="f" style="grid-column:1/-1">Pesan<textarea name="pesan" rows="2" maxlength="500">${esc(d.pesan)}</textarea></label>
        <label class="f">Muncul setelah (detik)<input type="number" name="muncul_setelah_detik" min="0" max="600" value="${esc(d.muncul_setelah_detik ?? 25)}"><small>Untuk halaman selain halaman buku.</small></label>
        <label class="f">Jangan tampil lagi selama (hari)<input type="number" name="jeda_hari" min="0" max="90" value="${esc(d.jeda_hari ?? 3)}"><small>Setelah pembaca menekan "Nanti saja".</small></label>
      </div>
    </section>
    <section class="card"><h2>Cara donasi</h2>
      <p class="hint">Isi minimal satu: rekening, QRIS, atau tautan donasi online (mis. Saweria, Trakteer, KitaBisa).</p>
      <h3>Rekening</h3>
      <div id="rek" class="grid" style="gap:.5rem"></div>
      <button type="button" class="btn btn-sm" id="add-rek" style="margin-top:.5rem">+ Tambah rekening</button>
      <h3 style="margin-top:1.25rem">QRIS</h3>
      <div class="row" style="align-items:flex-start">
        <img class="thumb thumb-sq" id="qris-img" alt="Pratinjau QRIS" ${d.qris ? `src="${esc(d.qris)}"` : 'hidden'}>
        <input type="hidden" name="qris" value="${esc(d.qris)}">
        <div class="row"><button type="button" class="btn btn-sm" id="up-qris">Unggah gambar QRIS</button><button type="button" class="btn btn-sm btn-danger" id="rm-qris" ${d.qris ? '' : 'hidden'}>Lepas</button></div>
      </div>
      <div class="grid g2" style="margin-top:1.25rem">
        <label class="f">Tautan donasi online<input type="url" name="tautan" placeholder="https://…" value="${esc(d.tautan)}"></label>
        <label class="f">Teks tautan<input type="text" name="label_tautan" maxlength="60" value="${esc(d.label_tautan)}"></label>
        <label class="f">WhatsApp konfirmasi <small>(62…, opsional)</small><input type="text" name="konfirmasi_whatsapp" inputmode="tel" value="${esc(d.konfirmasi_whatsapp)}"></label>
      </div>
    </section>
    <section class="card"><h2>Pratinjau popup</h2>
      <div class="pv-pop"><span class="ic">♥</span><div><p><b id="pv-j"></b></p><p class="muted" id="pv-p"></p></div>
        <div class="act"><span class="btn btn-accent btn-sm" id="pv-t"></span><span class="btn btn-sm">Nanti saja</span></div></div>
    </section>
    <div class="actionbar"><span class="note">Perubahan tampil di situs setelah disimpan (±10 detik).</span><button class="btn btn-primary" type="submit">Simpan donasi</button></div>
  </form>`);
  const f = $('#f-don');
  const rekRow = (r = {}) => {
    const el = document.createElement('div');
    el.className = 'grid'; el.style.cssText = 'grid-template-columns:1fr 1.3fr 1.3fr auto;gap:.5rem';
    el.innerHTML = `<input type="text" placeholder="Bank (mis. BSI)" data-k="bank" value="${esc(r.bank)}" aria-label="Bank"><input type="text" placeholder="Nomor rekening" data-k="nomor" inputmode="numeric" value="${esc(r.nomor)}" aria-label="Nomor rekening"><input type="text" placeholder="Atas nama" data-k="atas_nama" value="${esc(r.atas_nama)}" aria-label="Atas nama"><button type="button" class="icon-btn" aria-label="Hapus rekening">×</button>`;
    el.querySelector('button').addEventListener('click', () => { el.remove(); markDirty(); });
    $('#rek').append(el);
  };
  (d.rekening.length ? d.rekening : []).forEach(rekRow);
  $('#add-rek').addEventListener('click', () => rekRow());
  const setQris = (u) => { f.qris.value = u; const i = $('#qris-img'); if (u) { i.src = u; i.hidden = false; } else i.hidden = true; $('#rm-qris').hidden = !u; markDirty(); };
  $('#up-qris').addEventListener('click', async () => { const r = await pilihDanUnggah(); if (r) setQris(r.url); });
  $('#rm-qris').addEventListener('click', () => setQris(''));
  const pv = () => { $('#pv-j').textContent = f.judul.value; $('#pv-p').textContent = f.pesan.value; $('#pv-t').textContent = f.tombol.value || 'Donasi sekarang'; };
  f.addEventListener('input', () => { pv(); markDirty(); }); pv();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const donasi = Object.fromEntries(['judul', 'pesan', 'tombol', 'qris', 'tautan', 'label_tautan', 'konfirmasi_whatsapp', 'muncul_setelah_detik', 'jeda_hari'].map((k) => [k, fd.get(k)]));
    donasi.aktif = f.aktif.checked;
    donasi.rekening = $$('#rek > div').map((row) => Object.fromEntries($$('input', row).map((i) => [i.dataset.k, i.value.trim()]))).filter((r) => r.nomor);
    if (await aman(() => api('/pengaturan', { method: 'PUT', body: { donasi } }), 'Pengaturan donasi disimpan.')) { state.dirty = false; pollBuild(true); }
  });
}

// ——— Pengaturan situs ———
async function viewPengaturan() {
  const s = await api('/pengaturan');
  const showLog = location.hash.includes('log=1');
  const b = await api('/build');
  shell('Pengaturan situs', `
  <form id="f-set">
    <section class="card"><h2>Identitas</h2><div class="grid g2">
      <label class="f">Nama<input type="text" name="nama" value="${esc(s.nama)}"></label>
      <label class="f">Domain<input type="text" name="domain" value="${esc(s.domain)}"></label>
      <label class="f" style="grid-column:1/-1">Tagline<input type="text" name="tagline" value="${esc(s.tagline)}"></label>
      <label class="f" style="grid-column:1/-1">Deskripsi (SEO)<textarea name="deskripsi" rows="2">${esc(s.deskripsi)}</textarea></label>
    </div></section>
    <section class="card"><h2>Daftar buku</h2>
      <label class="check"><input type="checkbox" name="daftar_disahkan" ${s.daftar_disahkan ? 'checked' : ''}> Daftar buku sudah disahkan <small class="muted">(menghilangkan banner "Versi pratinjau")</small></label>
      <label class="f" style="margin-top:.8rem">Catatan banner pratinjau<textarea name="catatan_daftar" rows="2">${esc(s.catatan_daftar)}</textarea></label>
    </section>
    <section class="card"><h2>Kontak & pelaporan</h2><div class="grid g2">
      <label class="f">WhatsApp pelaporan <small>(62…)</small><input type="text" name="lapor_whatsapp" inputmode="tel" value="${esc(s.lapor_whatsapp)}"></label>
      <label class="f">Tautan formulir pelaporan <small>(menggantikan WhatsApp bila diisi)</small><input type="url" name="lapor_formulir" value="${esc(s.lapor_formulir)}"></label>
      <label class="f">Email kontak<input type="email" name="email_kontak" value="${esc(s.email_kontak)}"></label>
      <label class="f">Instagram<input type="text" name="instagram" placeholder="@akun" value="${esc(s.instagram)}"></label>
    </div></section>
    <section class="card"><h2>Pembaruan situs</h2>
      <p class="hint">Situs dibangun ulang otomatis setiap kali konten disimpan. Terakhir: ${b.terakhir?.at ? `${new Date(b.terakhir.at).toLocaleString('id-ID')} — ${b.terakhir.ok ? 'berhasil' : 'GAGAL'} (${(b.terakhir.ms / 1000).toFixed(1)} dtk)` : 'belum ada sejak server dinyalakan'}.</p>
      <div class="row"><button type="button" class="btn btn-sm" id="rebuild">Bangun ulang sekarang</button><button type="button" class="btn btn-sm" id="show-log">Lihat log</button></div>
      <pre class="log" id="log" ${showLog || b.terakhir?.ok === false ? '' : 'hidden'}>${esc(b.terakhir?.output || 'Belum ada log.')}</pre>
    </section>
    <div class="actionbar"><span class="note"></span><button class="btn btn-primary" type="submit">Simpan pengaturan</button></div>
  </form>`);
  const f = $('#f-set');
  f.addEventListener('input', markDirty);
  $('#rebuild').addEventListener('click', async () => { await aman(() => api('/build', { method: 'POST' }), 'Situs sedang dibangun ulang.'); pollBuild(true); });
  $('#show-log').addEventListener('click', () => ($('#log').hidden = !$('#log').hidden));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const o = Object.fromEntries(['nama', 'domain', 'tagline', 'deskripsi', 'catatan_daftar', 'lapor_whatsapp', 'lapor_formulir', 'email_kontak', 'instagram'].map((k) => [k, fd.get(k)]));
    o.daftar_disahkan = f.daftar_disahkan.checked;
    if (await aman(() => api('/pengaturan', { method: 'PUT', body: o }), 'Pengaturan disimpan.')) { state.dirty = false; pollBuild(true); }
  });
}

// ——— Pengguna ———
async function viewPengguna() {
  const { pengguna } = await api('/pengguna');
  shell('Pengguna', `
    <section class="card"><h2>Tim admin & editor</h2>
      <p class="hint"><b>Admin</b>: menerbitkan, menghapus, mengatur situs/donasi/pengguna. <b>Editor</b>: menulis ringkasan dan mengirim ke review.</p>
      <div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th></th></tr></thead><tbody>
      ${pengguna.map((u) => `<tr><td>${esc(u.nama)}</td><td>${esc(u.email)}</td><td><span class="pill ${u.peran === 'admin' ? 'terbit' : 'review'}">${u.peran}</span></td>
        <td style="text-align:right">${u.email === state.me.email ? '<span class="small muted">Anda</span>' : `<button class="btn btn-sm" data-reset="${esc(u.email)}">Reset sandi</button> <button class="btn btn-sm btn-danger" data-hapus="${esc(u.email)}">Hapus</button>`}</td></tr>`).join('')}
      </tbody></table></div>
    </section>
    <section class="card"><h2>Tambah pengguna</h2>
      <form id="f-user" class="grid g4" style="align-items:end">
        <label class="f">Nama<input type="text" name="nama" required></label>
        <label class="f">Email<input type="email" name="email" required></label>
        <label class="f">Peran<select name="peran"><option value="editor">Editor</option><option value="admin">Admin</option></select></label>
        <button class="btn btn-primary" type="submit">Tambah</button>
      </form>
      <p class="f-help" style="margin-top:.6rem">Kata sandi awal dibuat acak dan ditampilkan sekali. Bila login Google aktif, pengguna juga bisa masuk dengan akun Google ber-email sama.</p>
      <div id="sandi-baru"></div>
    </section>`);
  const tampilSandi = (email, sandi) => { $('#sandi-baru').innerHTML = `<p class="ok-box">Kata sandi awal <b>${esc(email)}</b>: <code>${esc(sandi)}</code><br>Kirimkan secara pribadi; minta ganti lewat menu Akun saya.</p>`; };
  $('#f-user').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const r = await aman(() => api('/pengguna', { method: 'POST', body: fd }), 'Pengguna ditambahkan.');
    if (r) { await viewPengguna(); if (r.sandi_awal) tampilSandi(r.user.email, r.sandi_awal); }
  });
  $$('[data-hapus]').forEach((b) => b.addEventListener('click', async () => {
    if (confirm(`Hapus akses ${b.dataset.hapus}?`) && await aman(() => api(`/pengguna/${encodeURIComponent(b.dataset.hapus)}`, { method: 'DELETE' }), 'Pengguna dihapus.')) viewPengguna();
  }));
  $$('[data-reset]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(`Buat kata sandi baru untuk ${b.dataset.reset}?`)) return;
    const sandi = Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 56]).join('');
    if (await aman(() => api('/pengguna', { method: 'POST', body: { email: b.dataset.reset, password: sandi } }), 'Kata sandi direset.')) tampilSandi(b.dataset.reset, sandi);
  }));
}

// ——— Akun saya ———
function viewAkun() {
  shell('Akun saya', `
    <section class="card" style="max-width:28rem"><h2>Ganti kata sandi</h2>
      <form id="f-pw" class="grid">
        <label class="f">Kata sandi lama<input type="password" name="lama" autocomplete="current-password" ${state.me.punya_sandi ? 'required' : ''}></label>
        <label class="f">Kata sandi baru <small>(min. 8 karakter)</small><input type="password" name="baru" minlength="8" autocomplete="new-password" required></label>
        <button class="btn btn-primary" type="submit">Simpan</button>
      </form>
    </section>`);
  $('#f-pw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    if (await aman(() => api('/me/sandi', { method: 'POST', body: fd }), 'Kata sandi diganti.')) e.target.reset();
  });
}

// ——— Router ———
async function route() {
  if (!state.me) return;
  const h = (location.hash || '#/').split('?')[0];
  const m = h.match(/^#\/buku\/(.+)$/);
  const isAdmin = state.me.peran === 'admin';
  try {
    if (m) await viewEditor(decodeURIComponent(m[1]));
    else if (h === '#/buku') await viewBuku();
    else if (h === '#/review') await viewBuku(true);
    else if (h === '#/urutan') await viewUrutan();
    else if (h === '#/media') await viewMedia();
    else if (h === '#/donasi' && isAdmin) await viewDonasi();
    else if (h === '#/pengaturan' && isAdmin) await viewPengaturan();
    else if (h === '#/pengguna' && isAdmin) await viewPengguna();
    else if (h === '#/akun') viewAkun();
    else await viewDasbor();
    window.scrollTo(0, 0);
  } catch (e) { if (state.me) toast(e.message, true); }
}
let lastHash = location.hash;
addEventListener('hashchange', () => {
  if (state.dirty && !confirm('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?')) { history.replaceState(null, '', lastHash); return; }
  state.dirty = false; lastHash = location.hash; route();
});
addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

async function start() {
  try {
    const r = await api('/me');
    state.me = r.user; state.topik = r.topik; state.jenjang = r.jenjang;
  } catch { if (!state.me) return; }
  await muatBuku().catch(() => {});
  lastHash = location.hash;
  pollBuild();
  route();
}
start();
