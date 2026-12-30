// Antrian build: satu build sekaligus, perubahan beruntun digabung (debounce), hasil ditukar atomik ke dist/.
import { spawn, execFile } from 'node:child_process';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export class Builder {
  constructor(cfg, { log = console } = {}) {
    this.cfg = cfg; this.log = log;
    this.state = 'idle'; this.pending = false; this.timer = null;
    this.last = { ok: null, at: null, ms: 0, output: '' };
    this.waiters = [];
  }
  status() { return { state: this.state, antre: this.pending, terakhir: this.last }; }
  schedule(delay = 1200) {
    if (!this.cfg.autoBuild) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), delay);
  }
  /** Promise yang selesai saat tidak ada build berjalan/antre (dipakai tes). */
  idle() { return this.state === 'idle' && !this.timer ? Promise.resolve(this.last) : new Promise((r) => this.waiters.push(r)); }
  async run() {
    this.timer = null;
    if (this.state === 'building') { this.pending = true; return; }
    this.state = 'building';
    const t0 = Date.now();
    const next = join(this.cfg.root, '.dist-next');
    rmSync(next, { recursive: true, force: true });
    const res = await new Promise((resolve) => {
      const p = spawn(process.execPath, [join(this.cfg.root, 'node_modules/astro/bin/astro.mjs'), 'build'], {
        cwd: this.cfg.root, env: { ...process.env, ASTRO_OUT_DIR: next, ASTRO_TELEMETRY_DISABLED: '1' },
      });
      let out = '';
      const add = (b) => { out = (out + b.toString()).slice(-20000); };
      p.stdout.on('data', add); p.stderr.on('data', add);
      p.on('close', (code) => resolve({ code, out }));
    });
    const ok = res.code === 0 && existsSync(join(next, 'index.html'));
    if (ok) {
      const old = join(this.cfg.root, '.dist-old');
      rmSync(old, { recursive: true, force: true });
      if (existsSync(this.cfg.distDir)) renameSync(this.cfg.distDir, old);
      renameSync(next, this.cfg.distDir);
      rmSync(old, { recursive: true, force: true });
    }
    // Bersihkan kode warna ANSI agar log terbaca di panel admin.
    this.last = { ok, at: new Date().toISOString(), ms: Date.now() - t0, output: res.out.replace(/\x1b\[[0-9;]*m/g, '').slice(-6000) };
    this.log[ok ? 'info' : 'error'](`[build] ${ok ? 'berhasil' : 'GAGAL'} dalam ${this.last.ms} ms`);
    this.state = 'idle';
    if (this.pending) { this.pending = false; return this.run(); }
    this.waiters.splice(0).forEach((r) => r(this.last));
    return this.last;
  }
}

/** Commit perubahan konten ke git lokal (riwayat + bahan migrasi). Gagal commit tidak menggagalkan simpan. */
export function gitCommit(cfg, pesan, user) {
  if (!cfg.gitCommit || !existsSync(join(cfg.root, '.git'))) return Promise.resolve(false);
  const opt = { cwd: cfg.root };
  const author = `${(user?.nama || user?.email || 'Admin').replace(/[<>]/g, '')} <${user?.email || 'admin@mantuba.local'}>`;
  return new Promise((resolve) => {
    execFile('git', ['add', '-A', '--', 'src/content/buku', 'src/data/site.json', 'public/images/uploads'], opt, (e) => {
      if (e) return resolve(false);
      execFile('git', ['-c', 'user.name=Admin Mantuba', '-c', 'user.email=admin@mantuba.local', 'commit', '-q', '-m', pesan, `--author=${author}`], opt, (e2) => resolve(!e2));
    });
  });
}
