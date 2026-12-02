// SPDX-License-Identifier: GPL-3.0-only
// app/Caddyfile (docs/ops/coolify-hosting.md) serves the PWA on the VPS. It must send the same
// security headers as app/vercel.json, whose CSP is the meta CSP plus frame-ancestors.
// The served behaviour (cache, MIME, SPA fallback) is checked by scripts/check-hosting.sh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf-8');
const caddy = read('Caddyfile');
const vercel = JSON.parse(read('vercel.json')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

function caddyHeader(name: string): string | undefined {
  const m = new RegExp(`^\\s*${name}\\s+"([^"]*)"`, 'm').exec(caddy);
  return m?.[1];
}

describe('app/Caddyfile', () => {
  const everyPath = vercel.headers.find((b) => b.source === '/(.*)');

  it('sends the same security headers as app/vercel.json', () => {
    expect(everyPath).toBeDefined();
    for (const { key, value } of everyPath?.headers ?? []) {
      expect(caddyHeader(key), key).toBe(value);
    }
  });

  it('the CSP is the meta CSP plus frame-ancestors', () => {
    const m = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(read('index.html'));
    expect(caddyHeader('Content-Security-Policy')).toBe(`${m?.[1]}; frame-ancestors 'none'`);
  });

  it('caches only /assets/ as immutable and serves wasm as application/wasm', () => {
    expect(caddy).toMatch(/@hashed path \/assets\/\*/);
    expect(caddy).toMatch(/header @hashed Cache-Control "public, max-age=31536000, immutable"/);
    expect(caddy).toMatch(/header @notHashed Cache-Control "public, max-age=0, must-revalidate"/);
    expect(caddy).toMatch(/header \*\.wasm Content-Type "application\/wasm"/);
  });
});
