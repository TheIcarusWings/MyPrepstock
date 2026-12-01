// SPDX-License-Identifier: GPL-3.0-only
// Field test of "Read from label" (ADR-0009 "Risks: real-world accuracy"; target: at least 80 % of
// fields correct). Runs the app's own reader (tesseract.js with the app's preprocessing, then the
// extractor) on every photo of a folder, in headless Chromium, and prints the accuracy per field.
// Development only: it starts the Vite dev server on tests/fieldtest/ (not part of any build), and
// nothing of it ships. The photos stay on this machine.
//
//   node scripts/field-test.mjs <folder> [--lang pt-PT] [--json]
//
// The folder holds the photos (.jpg, .jpeg, .png, .webp) and `labels.json` with what each label
// really says; a field left out is not scored:
//   { "tin.jpg": { "kcalPer100": 98, "basis": "g", "net": 400, "unit": "g", "count": 1 } }
// `kcalPer100` may be `kcalPerPack` instead for a label with only a per-pack column.
// PW_CHROMIUM_PATH may point at a pre-installed Chromium.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const APP_LANG_TO_OCR = {
  en: ['eng'],
  'pt-PT': ['por', 'eng'],
  es: ['spa', 'eng'],
  fr: ['fra', 'eng'],
  de: ['deu', 'eng'],
  it: ['ita', 'eng'],
  pl: ['pol', 'eng'],
  ru: ['rus', 'eng'],
  ja: ['jpn', 'eng'],
  'zh-Hans': ['chi_sim', 'eng'],
};

/** Compares one result with the truth: one entry per field that the truth names. */
export function scorePhoto(result, truth) {
  const fields = [];
  const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= Math.max(0.5, b * 0.005);
  const energy = result?.energy ?? null;
  if (truth.kcalPer100 !== undefined) {
    fields.push({ field: 'kcal per 100', ok: energy?.kind === 'per100' && near(energy.kcal, truth.kcalPer100), got: energy ? `${energy.kcal} (${energy.kind})` : '—', want: truth.kcalPer100 });
  }
  if (truth.kcalPerPack !== undefined) {
    fields.push({ field: 'kcal per pack', ok: energy?.kind === 'pack' && near(energy.kcal, truth.kcalPerPack), got: energy ? `${energy.kcal} (${energy.kind})` : '—', want: truth.kcalPerPack });
  }
  if (truth.basis !== undefined) {
    fields.push({ field: 'basis', ok: energy?.basis === truth.basis, got: energy?.basis ?? '—', want: truth.basis });
  }
  const size = result?.size ?? null;
  if (truth.net !== undefined) {
    fields.push({
      field: 'net quantity',
      ok: size !== null && near(size.amount, truth.net) && (truth.unit === undefined || size.unit === truth.unit),
      got: size ? `${size.amount} ${size.unit}` : '—',
      want: `${truth.net} ${truth.unit ?? ''}`.trim(),
    });
  }
  if (truth.count !== undefined) {
    fields.push({ field: 'multipack', ok: (size?.count ?? 1) === truth.count, got: size?.count ?? '—', want: truth.count });
  }
  return fields;
}

export function summarise(rows) {
  const byField = new Map();
  for (const row of rows) {
    for (const f of row.fields) {
      const s = byField.get(f.field) ?? { ok: 0, total: 0 };
      s.total += 1;
      if (f.ok) s.ok += 1;
      byField.set(f.field, s);
    }
  }
  const ok = [...byField.values()].reduce((n, s) => n + s.ok, 0);
  const total = [...byField.values()].reduce((n, s) => n + s.total, 0);
  return { byField: Object.fromEntries(byField), ok, total, accuracy: total ? ok / total : 0 };
}

async function main() {
  const args = process.argv.slice(2);
  const folder = args.find((a) => !a.startsWith('--'));
  const langArg = args.includes('--lang') ? args[args.indexOf('--lang') + 1] : 'en';
  const asJson = args.includes('--json');
  if (!folder || !existsSync(folder)) {
    console.error('Usage: node scripts/field-test.mjs <folder> [--lang pt-PT] [--json]');
    process.exit(2);
  }
  const langs = APP_LANG_TO_OCR[langArg];
  if (!langs) {
    console.error(`Unknown --lang ${langArg}; one of ${Object.keys(APP_LANG_TO_OCR).join(', ')}`);
    process.exit(2);
  }
  const labelsFile = join(folder, 'labels.json');
  const truths = existsSync(labelsFile) ? JSON.parse(readFileSync(labelsFile, 'utf-8')) : {};
  const photos = readdirSync(folder)
    .filter((f) => ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase()))
    .sort();

  const root = fileURLToPath(new URL('..', import.meta.url));
  const server = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'warn', server: { port: 0, host: 'localhost' } });
  await server.listen();
  const address = server.httpServer?.address();
  const base = `http://localhost:${typeof address === 'object' && address ? address.port : 5173}`;
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
  const rows = [];
  try {
    const page = await browser.newPage();
    await page.goto(`${base}/tests/fieldtest/index.html`);
    await page.waitForFunction(() => document.getElementById('state')?.textContent === 'ready', undefined, { timeout: 60_000 });
    for (const name of photos) {
      const ext = extname(name).toLowerCase().replace('.', '').replace('jpg', 'jpeg');
      const dataUrl = `data:image/${ext};base64,${readFileSync(join(folder, name)).toString('base64')}`;
      const result = await page.evaluate(([url, l]) => window.runFieldTest(url, l), [dataUrl, langs]);
      const fields = truths[name] ? scorePhoto(result, truths[name]) : [];
      rows.push({ name, ms: result?.ms ?? null, error: result?.error ?? null, result, fields });
      if (!asJson) {
        const marks = fields.map((f) => `${f.ok ? 'ok ' : 'XX '}${f.field}: ${f.got}${f.ok ? '' : ` (want ${f.want})`}`).join('; ');
        console.log(`${name}  ${result?.error ? `ERROR ${result.error}` : `${result.ms} ms`}  ${marks || '(no labels.json entry)'}`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  const summary = summarise(rows);
  if (asJson) {
    console.log(JSON.stringify({ lang: langArg, rows, summary }, null, 2));
    return;
  }
  console.log('');
  for (const [field, s] of Object.entries(summary.byField)) console.log(`${field.padEnd(14)} ${s.ok}/${s.total}`);
  console.log(`${'all fields'.padEnd(14)} ${summary.ok}/${summary.total} = ${(summary.accuracy * 100).toFixed(0)} % (target 80 %)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
