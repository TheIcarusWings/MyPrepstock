// Tiny static server for dist/ that mimics the Vercel settings in ../vercel.json
// (clean URLs, response headers, 404 page), so local checks see what production serves.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const vercel = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const exists = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };

export function start(port = 4321) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.endsWith('/') && p !== '/') { res.writeHead(308, { Location: p.slice(0, -1) + url.search }); return res.end(); }
    let file = join(root, p === '/' ? 'index.html' : p);
    let status = 200;
    if (!(await exists(file))) {
      if (await exists(file + '.html')) file += '.html';
      else { file = join(root, '404.html'); status = 404; }
    }
    const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' };
    for (const rule of vercel.headers || []) {
      if (new RegExp('^' + rule.source + '$').test(p)) for (const h of rule.headers) headers[h.key] = h.value;
    }
    let body = await readFile(file);
    if (/text|javascript|svg|xml|json/.test(headers['Content-Type']) && /gzip/.test(req.headers['accept-encoding'] || '')) {
      body = gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
    }
    res.writeHead(status, headers);
    res.end(body);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4321);
  await start(port);
  console.log(`MyPrepstock site: http://127.0.0.1:${port}`);
}
