// SPDX-License-Identifier: GPL-3.0-only
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DOMAIN_DIR = join(__dirname, '../../../src/domain');
const files = readdirSync(DOMAIN_DIR).filter((f) => f.endsWith('.ts'));

/** Removes comments and string-less noise so documentation may mention the forbidden names. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FORBIDDEN: Array<[string, RegExp]> = [
  ['Date.now', /\bDate\s*\.\s*now\b/],
  ['new Date() without arguments', /new\s+Date\s*\(\s*\)/],
  ['Math.random', /\bMath\s*\.\s*random\b/],
  ['fetch', /\bfetch\s*\(/],
  ['localStorage', /\blocalStorage\b/],
  ['sessionStorage', /\bsessionStorage\b/],
  ['indexedDB', /\bindexedDB\b/],
  ['navigator', /\bnavigator\b/],
  ['window', /\bwindow\b/],
  ['document', /\bdocument\s*\./],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['process.env', /\bprocess\s*\./],
  ['require', /\brequire\s*\(/],
  ['dynamic import', /\bimport\s*\(/],
];

describe('§3.1 domain purity', () => {
  it('finds the domain source files', () => {
    expect(files).toContain('types.ts');
    expect(files.length).toBeGreaterThan(8);
  });

  it.each(files)('%s imports only from ./ (other domain files)', (file) => {
    const src = stripComments(readFileSync(join(DOMAIN_DIR, file), 'utf8'));
    const specifiers = [...src.matchAll(/(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    const sideEffect = [...src.matchAll(/import\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const spec of [...specifiers, ...sideEffect]) expect(spec, `${file} imports ${spec}`).toMatch(/^\.\/[A-Za-z]+$/);
  });

  it.each(files)('%s has no I/O, clock or randomness', (file) => {
    const src = stripComments(readFileSync(join(DOMAIN_DIR, file), 'utf8'));
    for (const [name, re] of FORBIDDEN) expect(re.test(src), `${file} uses ${name}`).toBe(false);
  });

  it('every domain file carries the SPDX header', () => {
    for (const file of files) {
      expect(readFileSync(join(DOMAIN_DIR, file), 'utf8').startsWith('// SPDX-License-Identifier: GPL-3.0-only')).toBe(true);
    }
  });
});
