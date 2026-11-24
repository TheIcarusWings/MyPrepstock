// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// Build checks (docs/architecture.md 10.2 rule 1, 18.1):
//  1. a production build of the OFF entry contains no staging host and no staging credentials;
//  2. the entry chunk stays small: the client, mapper and transports live in a lazy chunk;
//  3. if `dist/` exists (after `npm run build`), no file in it names the staging host.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { build, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';

const appRoot = join(import.meta.dirname, '..', '..', '..');
const STAGING = /openfoodfacts\.net|off:off|b2ZmOm9mZg/; // b2ZmOm9mZg = base64 "off:off"

async function bundle(mode: 'production' | 'development') {
  const out = await build({
    configFile: false,
    root: appRoot,
    mode,
    logLevel: 'silent',
    define: { 'import.meta.env.DEV': JSON.stringify(mode === 'development') },
    build: {
      write: false,
      minify: true,
      lib: { entry: join(appRoot, 'src/services/off/index.ts'), formats: ['es'], fileName: 'off' },
      rollupOptions: { external: [/^@capacitor\//] },
    },
  });
  const outputs = (Array.isArray(out) ? out : [out]) as Rolldown.RolldownOutput[];
  return outputs
    .flatMap((o) => o.output)
    .filter((c): c is Rolldown.OutputChunk => c.type === 'chunk');
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('production bundle', { timeout: 60_000 }, () => {
  it('has no staging host; development does', async () => {
    const prod = await bundle('production');
    for (const chunk of prod) expect(chunk.code).not.toMatch(STAGING);
    expect(prod.some((c) => c.code.includes('world.openfoodfacts.org'))).toBe(true);
    const dev = await bundle('development');
    expect(dev.some((c) => c.code.includes('world.openfoodfacts.net'))).toBe(true);
  });

  it('keeps the client out of the entry chunk', async () => {
    const chunks = await bundle('production');
    const entry = chunks.find((c) => c.isEntry)!;
    expect(entry.code).not.toContain('api/');
    expect(entry.code).not.toContain('product_not_found');
    expect(entry.code.length).toBeLessThan(3_000);
    const lazy = chunks
      .filter((c) => !c.isEntry)
      .map((c) => c.code)
      .join('\n');
    expect(lazy).toContain('product_not_found');
  });

  it('dist/ (when built) never names the staging host', () => {
    const dist = join(appRoot, 'dist');
    if (!existsSync(dist)) return;
    for (const file of walk(dist).filter((f) => /\.(js|html|json|webmanifest)$/.test(f)))
      expect(readFileSync(file, 'utf-8'), file).not.toMatch(/openfoodfacts\.net/);
  });
});
