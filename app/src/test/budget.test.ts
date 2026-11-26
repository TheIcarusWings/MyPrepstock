// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The bundle-budget check (docs/architecture.md 18.1) on a fabricated dist/ folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BUDGETS,
  check,
  desktopChunks,
  initialScripts,
  measure,
  precacheUrls,
} from '../../scripts/check-budget.mjs';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Incompressible bytes, so gzip size is about the byte count. */
const noise = (bytes: number) => randomBytes(bytes);

function fakeDist(opts: { jsBytes: number; fontBytes: number; lazyBytes?: number }) {
  const dist = mkdtempSync(join(tmpdir(), 'mp-dist-'));
  dirs.push(dist);
  mkdirSync(join(dist, 'assets'));
  mkdirSync(join(dist, 'fonts'));
  writeFileSync(join(dist, 'assets', 'index.js'), noise(opts.jsBytes));
  writeFileSync(join(dist, 'assets', 'lazy.js'), noise(opts.lazyBytes ?? 10));
  writeFileSync(join(dist, 'fonts', 'inter.woff2'), noise(opts.fontBytes));
  writeFileSync(
    join(dist, 'index.html'),
    '<html><head><script src="/theme-init.js"></script><script type="module" crossorigin src="/assets/index.js"></script></head></html>',
  );
  writeFileSync(join(dist, 'theme-init.js'), 'x');
  writeFileSync(
    join(dist, 'sw.js'),
    'precacheAndRoute([{url:"index.html",revision:"a"},{url:"assets/index.js",revision:null},{url:"assets/lazy.js",revision:null},{url:"fonts/inter.woff2",revision:"b"}],{})',
  );
  return dist;
}

describe('bundle budget', () => {
  it('finds the scripts the HTML loads up front and the precache list', () => {
    expect(
      initialScripts(
        '<script src="/a.js"></script><link rel="modulepreload" crossorigin href="/b.js"><link rel="stylesheet" href="/c.css"><script src="https://cdn.example/x.js"></script>',
      ),
    ).toEqual(['/a.js', '/b.js']);
    expect(
      precacheUrls(
        's.precacheAndRoute([{url:"a.js",revision:null},{url:"b/c.png",revision:"x"}],{})',
      ),
    ).toEqual(['a.js', 'b/c.png']);
  });

  it('passes a small build, counting only the initial JS (not lazy chunks)', () => {
    const rows = check(
      fakeDist({ jsBytes: 100 * 1024, fontBytes: 50 * 1024, lazyBytes: 3 * 1024 * 1024 }),
    );
    expect(rows.every((r) => r.ok)).toBe(true);
    const m = measure(
      fakeDist({ jsBytes: 100 * 1024, fontBytes: 50 * 1024, lazyBytes: 3 * 1024 * 1024 }),
    );
    expect(m.initialJsGzip).toBeLessThan(110 * 1024);
    expect(m.precacheEntries).toBe(4);
  });

  it('fails when the initial JS exceeds 350 KB gzip', () => {
    const rows = check(fakeDist({ jsBytes: BUDGETS.initialJsGzip + 20 * 1024, fontBytes: 1000 }));
    expect(rows.find((r) => r.name.startsWith('Initial JS'))?.ok).toBe(false);
  });

  it('fails when the fonts exceed 120 KB', () => {
    const rows = check(fakeDist({ jsBytes: 1000, fontBytes: BUDGETS.fonts + 1 }));
    expect(rows.find((r) => r.name === 'Fonts')?.ok).toBe(false);
  });

  it('fails when the precache exceeds 4.5 MB', () => {
    const rows = check(fakeDist({ jsBytes: 1000, fontBytes: 1000, lazyBytes: BUDGETS.precache }));
    expect(rows.find((r) => r.name.startsWith('PWA precache'))?.ok).toBe(false);
  });

  it('measures the desktop layout chunk on its own, and fails it above 25 KB gzip', () => {
    expect(desktopChunks(['desktopLayout-AbC_1.js', 'desktop-x.js', 'index.js', 'desktopLayout-a.css'])).toEqual([
      'desktopLayout-AbC_1.js',
    ]);
    const dist = fakeDist({ jsBytes: 1000, fontBytes: 1000 });
    writeFileSync(join(dist, 'assets', 'desktopLayout-abc.js'), noise(BUDGETS.desktopChunkGzip + 1024));
    const row = check(dist).find((r) => r.name.startsWith('Desktop layout chunk'));
    expect(row?.ok).toBe(false);
    expect(measure(dist).initialJsGzip).toBeLessThan(2 * 1024);
  });

  it('uses the budgets of section 18.1 and the desktop spec', () => {
    expect(BUDGETS).toEqual({
      initialJsGzip: 350 * 1024,
      fonts: 120 * 1024,
      precache: 4608 * 1024,
      desktopChunkGzip: 25 * 1024,
    });
  });
});
