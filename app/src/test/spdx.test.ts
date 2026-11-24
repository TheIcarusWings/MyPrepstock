// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// Every source file starts with the licence header (CLAUDE.md, Licence).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const appRoot = join(import.meta.dirname, '..', '..');
const ROOTS = ['src', 'scripts', 'tests', 'public'];
const EXTENSIONS = /\.(ts|tsx|js|mjs|mts|css|html)$/;
const SKIP = new Set(['node_modules', 'dist']);
const MARK = 'SPDX-License-Identifier: GPL-3.0-only';

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    SKIP.has(e.name) ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

describe('licence headers', () => {
  const files = [
    ...ROOTS.flatMap((r) => walk(join(appRoot, r))),
    ...['vite.config.ts', 'playwright.config.ts', 'eslint.config.js', 'index.html'].map((f) =>
      join(appRoot, f),
    ),
  ].filter((f) => EXTENSIONS.test(f));

  it('finds source files to check', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('every source file carries the SPDX GPL-3.0-only header in its first lines', () => {
    const missing = files.filter(
      (f) => !readFileSync(f, 'utf-8').split('\n').slice(0, 5).join('\n').includes(MARK),
    );
    expect(missing.map((f) => relative(appRoot, f))).toEqual([]);
  });
});
