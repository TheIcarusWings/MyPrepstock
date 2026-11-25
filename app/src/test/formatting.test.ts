// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// Every date and number shown goes through i18n/format, with the formatting locale of the app
// language (docs/architecture.md 14.4; T20, after a review found dates that looked like the
// browser's locale). No screen may format with the runtime's default locale: no
// `toLocaleDateString()` / `toLocaleString()` / `toLocaleTimeString()`, and no `Intl` formatter built
// without a locale argument.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '..');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const IMPLICIT = [
  /\.toLocale(Date|Time)?String\(\s*\)/,
  /\.toLocale(Date|Time)?String\(\s*(undefined|\[\])/,
  /new Intl\.(DateTimeFormat|NumberFormat|ListFormat|RelativeTimeFormat|PluralRules)\(\s*(\)|undefined|\[\]|\{)/,
];

describe('formatting locale', () => {
  const files = walk(src).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));

  it('finds the sources', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('no source formats with the runtime default locale', () => {
    const found = files.flatMap((file) =>
      readFileSync(file, 'utf-8')
        .split('\n')
        .map((line, i) => ({ line, at: `${relative(src, file)}:${i + 1}` }))
        .filter(({ line }) => IMPLICIT.some((re) => re.test(line)))
        .map(({ at, line }) => `${at}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });
});
