// SPDX-License-Identifier: GPL-3.0-only
// Illustration budget and safety check: docs/architecture.md section 13.5 and task T30. Exits 1 when
// a file in src/ui/illustrations/assets breaks a rule:
//   - only .svg files, each <= 30 KB, all together <= 300 KB (uncompressed, both themes)
//   - every drawing has a -light and a -dark file
//   - SVGO-optimised (optimising the file again changes nothing)
//   - viewBox set, no fixed width/height on the root
//   - no scripts or event handlers, no external references, no embedded raster images or fonts,
//     no text (the images must work in every language)
//   - colours as fill/stroke attributes: no <style>, style="", class="" or currentColor
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { optimize } from 'svgo';

const KB = 1024;
export const LIMITS = { file: 30 * KB, total: 300 * KB };

/** The one SVGO configuration, shared with scripts/gen-illustrations.mjs. */
export const SVGO_CONFIG = { multipass: true, plugins: ['preset-default'] };

const FORBIDDEN = [
  [/<script\b/i, 'contains a <script>'],
  [/\son[a-z]+\s*=/i, 'contains an event handler attribute'],
  [/<(image|foreignObject|iframe|use)\b/i, 'contains <image>, <use>, <foreignObject> or <iframe>'],
  [/<(text|tspan|textPath|font|font-face)\b/i, 'contains text or an embedded font'],
  [/@font-face|@import/i, 'contains @font-face or @import'],
  [/\b(?:xlink:)?href\s*=/i, 'contains a reference (href)'],
  [/url\(\s*['"]?(?!#)/i, 'contains an external url()'],
  [/data:/i, 'contains a data: URI'],
  [/<!ENTITY|<!DOCTYPE/i, 'contains a DOCTYPE or entity'],
  [/<style\b|\sstyle\s*=|\sclass\s*=/i, 'styles with CSS instead of fill attributes'],
  [/currentColor/i, 'uses currentColor, which depends on page styles'],
];

/** Problems of one SVG source, as human-readable strings (empty when it is fine). */
export function svgProblems(source) {
  const problems = [];
  const root = /<svg\b[^>]*>/i.exec(source)?.[0];
  if (!root) return ['is not an SVG'];
  if (!/\sviewBox\s*=/.test(root)) problems.push('has no viewBox');
  if (/\s(width|height)\s*=/.test(root)) problems.push('has a fixed width or height');
  for (const [pattern, message] of FORBIDDEN) if (pattern.test(source)) problems.push(message);
  // Any http(s) URL other than the SVG namespace is an external reference.
  if (/https?:\/\//i.test(source.replaceAll('http://www.w3.org/2000/svg', '')))
    problems.push('contains an external URL');
  if (optimize(source, SVGO_CONFIG).data !== source) problems.push('is not SVGO-optimised');
  return problems;
}

export function checkIllustrations(dir, limits = LIMITS) {
  const errors = [];
  const files = existsSync(dir) ? readdirSync(dir).sort() : [];
  const sizes = {};
  for (const name of files) {
    if (!name.endsWith('.svg')) {
      errors.push(`${name}: only .svg files belong in the illustration assets`);
      continue;
    }
    const source = readFileSync(join(dir, name), 'utf-8');
    sizes[name] = Buffer.byteLength(source);
    if (sizes[name] > limits.file)
      errors.push(`${name}: ${(sizes[name] / KB).toFixed(1)} KB, over ${limits.file / KB} KB`);
    for (const problem of svgProblems(source)) errors.push(`${name}: ${problem}`);
    const pair = /^(.+)-(light|dark)\.svg$/.exec(name);
    if (!pair) errors.push(`${name}: must be named <id>-light.svg or <id>-dark.svg`);
    else if (!files.includes(`${pair[1]}-${pair[2] === 'light' ? 'dark' : 'light'}.svg`))
      errors.push(`${name}: the other theme's variant is missing`);
  }
  const names = Object.keys(sizes);
  if (names.length === 0) errors.push('no illustrations found');
  const total = names.reduce((sum, n) => sum + sizes[n], 0);
  if (total > limits.total)
    errors.push(`set: ${(total / KB).toFixed(1)} KB, over ${limits.total / KB} KB`);
  const largest = names.reduce((a, b) => (sizes[a] >= sizes[b] ? a : b), names[0]);
  return {
    errors,
    count: names.length,
    total,
    largest: largest ? { name: largest, size: sizes[largest] } : null,
  };
}

function main() {
  const dir = fileURLToPath(new URL('../src/ui/illustrations/assets', import.meta.url));
  const { errors, count, total, largest } = checkIllustrations(dir);
  const kb = (n) => `${(n / KB).toFixed(1)} KB`;
  console.log(
    `${errors.length ? 'FAIL' : 'PASS'}  Illustrations: ${count} files, ${kb(total)} (budget ${kb(LIMITS.total)})` +
      (largest ? `, largest ${largest.name} ${kb(largest.size)} (budget ${kb(LIMITS.file)})` : ''),
  );
  if (errors.length) {
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
