// Penyaji berkas statis: gzip/brotli (di-cache di memori), header cache per jenis aset, aman dari path traversal.
import { createReadStream, statSync, readFileSync } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { gzipSync, brotliCompressSync, constants as Z } from 'node:zlib';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.avif': 'image/avif', '.woff2': 'font/woff2', '.yml': 'text/yaml; charset=utf-8',
};
const KOMPRES = new Set(['.html', '.css', '.js', '.mjs', '.json', '.webmanifest', '.xml', '.txt', '.svg']);
const cache = new Map(); // key: path|mtime|enc → Buffer

function cacheControl(urlPath, ext) {
  if (urlPath.startsWith('/_astro/')) return 'public, max-age=31536000, immutable';
  if (urlPath === '/sw.js' || ext === '.html' || ext === '.webmanifest') return 'no-cache';
  if (urlPath.startsWith('/images/uploads/')) return 'public, max-age=86400';
  if (/\.(png|jpe?g|webp|svg|ico|avif|gif|woff2)$/.test(urlPath)) return 'public, max-age=604800';
  return 'public, max-age=3600';
}

export function resolveFile(root, urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (p.includes('\0')) return null;
  const full = normalize(join(root, p));
  if (full !== root && !full.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  for (const cand of [full, join(full, 'index.html'), full.replace(/\/$/, '') + '.html']) {
    try { const st = statSync(cand); if (st.isFile()) return { file: cand, st }; } catch { /* lanjut */ }
  }
  return null;
}

export function serveStatic(req, res, root, { notFound = '404.html', notFoundStatus = 404, extraHeaders = {}, prefix = '' } = {}) {
  const url = new URL(req.url, 'http://x');
  const rel = prefix && url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) || '/' : url.pathname;
  let hit = resolveFile(root, rel);
  let status = 200;
  if (hit && hit.file.endsWith('index.html') && !url.pathname.endsWith('/') && !url.pathname.endsWith('.html')) {
    res.writeHead(301, { Location: url.pathname + '/' + url.search }); res.end(); return;
  }
  if (!hit) {
    hit = resolveFile(root, '/' + notFound);
    status = notFoundStatus;
    if (!hit) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Tidak ditemukan'); return; }
  }
  const ext = extname(hit.file).toLowerCase();
  const etag = `W/"${hit.st.size.toString(36)}-${hit.st.mtimeMs.toString(36)}"`;
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': status !== 200 ? 'no-cache' : cacheControl(rel, ext),
    ETag: etag, Vary: 'Accept-Encoding', ...extraHeaders,
  };
  if (status === 200 && req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
  const accept = String(req.headers['accept-encoding'] || '');
  const enc = KOMPRES.has(ext) && hit.st.size > 512 ? (/\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null) : null;
  if (enc) {
    const key = `${hit.file}|${hit.st.mtimeMs}|${enc}`;
    let buf = cache.get(key);
    if (!buf) {
      const raw = readFileSync(hit.file);
      buf = enc === 'br' ? brotliCompressSync(raw, { params: { [Z.BROTLI_PARAM_QUALITY]: 9 } }) : gzipSync(raw, { level: 9 });
      if (cache.size > 2000) cache.clear();
      cache.set(key, buf);
    }
    res.writeHead(status, { ...headers, 'Content-Encoding': enc, 'Content-Length': buf.length });
    res.end(req.method === 'HEAD' ? undefined : buf);
    return;
  }
  res.writeHead(status, { ...headers, 'Content-Length': hit.st.size });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(hit.file).pipe(res);
}
