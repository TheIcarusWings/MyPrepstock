// SPDX-License-Identifier: GPL-3.0-only
// Synthetic label photos for the "Read from label" tests (ADR-0009): nutrition tables with no
// brand, drawn as HTML and screenshotted by Chromium, then saved as PNG under
// tests/fixtures/labels/. The "photo" variants are tilted a few degrees on a tinted background,
// like a hand-held shot, so the deskew path runs. Run: node scripts/gen-label-fixtures.mjs
// (PW_CHROMIUM_PATH may point at a pre-installed Chromium).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const OUT = fileURLToPath(new URL('../tests/fixtures/labels/', import.meta.url));

const table = (rows, foot) => `
<table>
${rows.map(([a, b], i) => `<tr${i === 0 ? ' class="h"' : ''}><td>${a}</td><td>${b}</td></tr>`).join('\n')}
</table>
${foot ? `<p class="net">${foot}</p>` : ''}`;

const LABELS = {
  // English, per 100 g, kJ and kcal, net weight with the ℮ mark.
  'label-en-rice': table(
    [
      ['Nutrition', 'per 100 g'],
      ['Energy', '1490 kJ / 351 kcal'],
      ['Fat', '0.9 g'],
      ['Carbohydrate', '77 g'],
      ['Protein', '7.1 g'],
      ['Salt', '0.01 g'],
    ],
    'Net weight 1 kg ℮',
  ),
  // Portuguese (pt-PT), the canvas sample: per 100 g, net weight 400 g.
  'label-pt-beans': table(
    [
      ['Informação nutricional', 'por 100 g'],
      ['Energia', '412 kJ / 98 kcal'],
      ['Lípidos', '0,5 g'],
      ['Hidratos de carbono', '13 g'],
      ['Proteínas', '6,9 g'],
      ['Sal', '0,6 g'],
    ],
    'Peso líquido 400 g ℮',
  ),
  // Water: a multipack, no energy.
  'label-en-water': table(
    [
      ['Natural mineral water', ''],
      ['Dry residue at 180 °C', '96 mg/l'],
      ['Calcium', '12 mg/l'],
    ],
    '6 x 1.5 L',
  ),
  // No energy and no size: "could not read".
  'label-blank': `<p class="plain">Store in a cool, dry place.<br>Once opened, keep refrigerated.</p>`,
};

const html = (body, tilt) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0}
  body{width:${tilt ? 760 : 680}px;height:${tilt ? 640 : 560}px;display:flex;align-items:center;justify-content:center;
    background:${tilt ? '#8c8676' : '#efeadc'};font-family:'DejaVu Sans','Liberation Sans',Arial,sans-serif}
  .lbl{width:600px;padding:26px 30px;background:#efeadc;color:#1e1d19;font-size:26px;line-height:38px;
    transform:rotate(${tilt}deg);box-shadow:${tilt ? '0 6px 24px rgba(0,0,0,.35)' : 'none'}}
  table{width:100%;border-collapse:collapse}
  td{padding:3px 0;border-top:2px solid #a8a18a}
  td+td{text-align:right}
  tr.h td{border-top:0;font-weight:700}
  .net{margin:18px 0 0;font-weight:700;font-size:30px}
  .plain{margin:0;font-size:30px;line-height:46px}
</style></head><body><div class="lbl">${body}</div></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
try {
  mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [name, body] of Object.entries(LABELS)) {
    for (const tilt of [0, 3]) {
      if (tilt && name === 'label-blank') continue;
      await page.setViewportSize({ width: tilt ? 760 : 680, height: tilt ? 640 : 560 });
      await page.setContent(html(body, tilt));
      const file = join(OUT, `${name}${tilt ? '-photo' : ''}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
  }
} finally {
  await browser.close();
}
