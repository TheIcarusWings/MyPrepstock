// SPDX-License-Identifier: GPL-3.0-only
// Checks the generated Android icon layers (T23). Zapstore rejects an adaptive icon whose
// foreground is a solid colour, so for every density this verifies that ic_launcher_foreground.png
//   - has transparent pixels (it is a mark, not a filled square), and
//   - its visible pixels are not all one colour (several distinct colours, non-zero variance).
// The monochrome layer and the notification icon must be a white silhouette on transparency.
// Usage: node scripts/check-adaptive-icon.mjs   (exits 1 on a failure)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from './png.mjs';

const res = join(fileURLToPath(new URL('..', import.meta.url)), 'android/app/src/main/res');
const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

/** Alpha coverage and colour statistics of the fully opaque pixels of a PNG. */
export function stats(path) {
  const { width, height, data, hasAlpha } = decodePng(readFileSync(path));
  const total = width * height;
  let transparent = 0;
  let opaque = 0;
  const colours = new Set();
  const sum = [0, 0, 0];
  const squares = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) transparent++;
    if (data[i + 3] !== 255) continue;
    opaque++;
    colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    for (let c = 0; c < 3; c++) {
      sum[c] += data[i + c];
      squares[c] += data[i + c] ** 2;
    }
  }
  const deviation = sum.map((s, c) =>
    Math.sqrt(Math.max(0, squares[c] / opaque - (s / opaque) ** 2)),
  );
  return {
    size: `${width}x${height}`,
    hasAlpha,
    transparent: transparent / total,
    opaque: opaque / total,
    colours: colours.size,
    deviation,
    white: colours.size === 1 && colours.has(0xffffff),
  };
}

const pct = (n) => `${(n * 100).toFixed(1)} %`;
let failed = false;
function report(ok, file, s, note) {
  if (!ok) failed = true;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${file.padEnd(46)} ${s.size.padEnd(9)} transparent ${pct(s.transparent).padStart(6)}  ` +
      `opaque ${pct(s.opaque).padStart(6)}  colours ${String(s.colours).padStart(3)}  ` +
      `sd(R,G,B) ${s.deviation.map((d) => d.toFixed(1)).join(', ')}  ${note}`,
  );
}

for (const density of DENSITIES) {
  const file = `mipmap-${density}/ic_launcher_foreground.png`;
  const s = stats(join(res, file));
  const ok =
    s.hasAlpha &&
    s.transparent > 0.2 &&
    s.opaque > 0.05 &&
    s.colours >= 3 &&
    Math.max(...s.deviation) > 10;
  report(ok, file, s, 'not a solid colour');
}
for (const density of DENSITIES) {
  for (const file of [
    `mipmap-${density}/ic_launcher_monochrome.png`,
    `drawable-${density}/ic_stat_myprepstock.png`,
  ]) {
    const s = stats(join(res, file));
    report(
      s.hasAlpha && s.transparent > 0.2 && s.opaque > 0.05 && s.white,
      file,
      s,
      'white silhouette',
    );
  }
}
if (failed) process.exit(1);
console.log(
  'Adaptive icon foreground is not a solid colour; monochrome layers are white on transparent.',
);
