// SPDX-License-Identifier: GPL-3.0-only
// The illustration check (docs/architecture.md 13.5, T30): the delivered set passes, and each rule
// rejects what it should.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkIllustrations, svgProblems } from '../../../scripts/check-illustrations.mjs';

const assets = join(process.cwd(), 'src/ui/illustrations/assets');
const SQUARE = '<path fill="#0f5c4d" d="M0 0h8v8H0z"/>';
const svg = (body: string, root = 'viewBox="0 0 8 8"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;
const OK = svg(SQUARE);

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});
function folder(files: Record<string, string>) {
  dir = mkdtempSync(join(tmpdir(), 'mp-illustrations-'));
  for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, name), source);
  return dir;
}

describe('check-illustrations', () => {
  it('the delivered set passes and is within the budget', () => {
    const result = checkIllustrations(assets);
    expect(result.errors).toEqual([]);
    expect(result.count).toBeGreaterThanOrEqual(28);
    expect(result.total).toBeLessThanOrEqual(300 * 1024);
    expect(result.largest!.size).toBeLessThanOrEqual(30 * 1024);
  });

  it('accepts a minimal optimised SVG', () => {
    expect(svgProblems(OK)).toEqual([]);
  });

  it.each([
    ['a script', svg(`<script>alert(1)</script>${SQUARE}`), 'script'],
    ['an event handler', svg('<path fill="#000" d="M0 0h8v8H0z" onclick="x()"/>'), 'event handler'],
    ['an embedded raster', svg('<image href="data:image/png;base64,AAAA"/>'), '<image>'],
    [
      'an external reference',
      svg('<path fill="url(https://example.org/a.svg#g)" d="M0 0h8v8H0z"/>'),
      'external',
    ],
    ['text', svg('<text x="0" y="8" fill="#000">Water</text>'), 'text'],
    ['CSS styling', svg('<path style="fill:#000" d="M0 0h8v8H0z"/>'), 'CSS'],
    ['currentColor', svg('<path fill="currentColor" d="M0 0h8v8H0z"/>'), 'currentColor'],
    ['a fixed size', svg(SQUARE, 'width="8" height="8" viewBox="0 0 8 8"'), 'fixed width'],
    ['no viewBox', `<svg xmlns="http://www.w3.org/2000/svg">${SQUARE}</svg>`, 'viewBox'],
    [
      'unoptimised markup',
      svg('<!-- note -->\n  <rect x="0" y="0" width="8" height="8" fill="#0F5C4D"></rect>'),
      'SVGO',
    ],
  ])('rejects %s', (_name, source, expected) => {
    expect(svgProblems(source).join('; ')).toContain(expected);
  });

  it('requires both themes, the naming scheme and SVG files only', () => {
    const { errors } = checkIllustrations(
      folder({ 'cans-light.svg': OK, 'radio.svg': OK, 'photo.png': 'x' }),
    );
    expect(errors).toContain("cans-light.svg: the other theme's variant is missing");
    expect(errors).toContain('radio.svg: must be named <id>-light.svg or <id>-dark.svg');
    expect(errors.join('; ')).toContain('photo.png: only .svg files');
  });

  it('enforces the per-file and total size limits', () => {
    const { errors } = checkIllustrations(folder({ 'a-light.svg': OK, 'a-dark.svg': OK }), {
      file: 50,
      total: 120,
    });
    expect(errors.filter((e) => e.includes('over'))).toHaveLength(3);
  });
});
