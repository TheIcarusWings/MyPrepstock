// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The dev seed never reaches a production build (src/devSeed.ts): when dist/ exists (after
// `npm run build`), no file in it carries the module or the sample household. The production
// Playwright test (tests/e2e/startup.spec.ts) checks the same from the browser.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dist = join(import.meta.dirname, '..', 'dist');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('production build', () => {
  it.skipIf(!existsSync(join(dist, 'index.html')))('contains no dev seed', () => {
    const files = walk(dist).filter((f) => /\.(js|html)$/.test(f));
    expect(files.some((f) => /devSeed/.test(f))).toBe(false);
    for (const file of files) {
      const text = readFileSync(file, 'utf-8');
      expect(text, file).not.toContain('Kit de primeiros socorros');
      expect(text, file).not.toContain('p_paracetamol');
    }
  });
});
