// SPDX-License-Identifier: GPL-3.0-only
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
// App Store metadata check (T27, T34, docs/release/app-store-metadata/README.md). Counts Unicode
// characters as App Store Connect does, except keywords, which are counted in UTF-8 bytes (the
// strictest reading of the 100 limit, safe for ja, zh and ru). Checks the keyword format and that
// every shipped App Store localisation has a folder. Exits 1 on any problem.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../docs/release/app-store-metadata');

/** Per-locale files and their App Store Connect limits. */
const LIMITS = {
  'name.txt': 30,
  'subtitle.txt': 30,
  'promotional-text.txt': 170,
  'description.txt': 4000,
  'keywords.txt': 100,
  'whats-new.txt': 4000,
};
/** Fields whose limit is counted in UTF-8 bytes instead of characters. */
const BYTE_FIELDS = new Set(['keywords.txt']);
/** App Store Connect localisations of the ten app languages (README of that folder has the mapping). */
const REQUIRED_LOCALES = ['en', 'pt-PT', 'es-ES', 'fr-FR', 'de-DE', 'it', 'pl', 'ru', 'ja', 'zh-Hans'];
/** Russia: the tip jar (In-App Purchase) may not work there, so the ru listing must not mention tips. */
const NO_TIPS = { ru: /чаев|донат|пожертвован|tip/i };
const SHARED = { 'review-notes.txt': 4000 };
const URL_LINES = ['Support URL', 'Marketing URL', 'Privacy Policy URL'];

/** Field text as pasted: the file without its final newline. */
const read = (path) => readFileSync(path, 'utf8').replace(/\r?\n$/, '');
const chars = (text) => [...text].length;
const bytes = (text) => Buffer.byteLength(text, 'utf8');
const words = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const problems = [];
const rows = [];

function check(label, path, limit, unit = 'characters') {
  if (!existsSync(path)) {
    problems.push(`${label}: missing`);
    return null;
  }
  const text = read(path);
  const n = unit === 'bytes' ? bytes(text) : chars(text);
  const ok = n > 0 && n <= limit;
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(30)} ${String(n).padStart(4)} / ${limit}${unit === 'bytes' ? ' bytes' : ''}`);
  if (!ok) problems.push(`${label}: ${n} ${unit} (limit ${limit}, must not be empty)`);
  return text;
}

const locales = readdirSync(ROOT).filter((d) => statSync(join(ROOT, d)).isDirectory()).sort();
for (const required of REQUIRED_LOCALES) if (!locales.includes(required)) problems.push(`${required}: folder missing`);
for (const locale of locales) {
  if (!REQUIRED_LOCALES.includes(locale)) problems.push(`${locale}: not a known App Store localisation folder`);
  const dir = join(ROOT, locale);
  const text = {};
  for (const [file, limit] of Object.entries(LIMITS)) text[file] = check(`${locale}/${file}`, join(dir, file), limit, BYTE_FIELDS.has(file) ? 'bytes' : 'characters');

  const noTips = NO_TIPS[locale];
  if (noTips) {
    for (const file of Object.keys(LIMITS)) if (text[file] && noTips.test(text[file])) problems.push(`${locale}/${file}: mentions tips`);
  }

  const keywords = text['keywords.txt'];
  if (keywords !== null) {
    const list = keywords.split(',');
    if (/,\s/.test(keywords) || /\s,/.test(keywords)) problems.push(`${locale}/keywords.txt: space next to a comma`);
    if (list.some((k) => k.trim() === '')) problems.push(`${locale}/keywords.txt: empty keyword`);
    const lower = list.map((k) => k.trim().toLowerCase());
    const dupes = lower.filter((k, i) => lower.indexOf(k) !== i);
    if (dupes.length) problems.push(`${locale}/keywords.txt: repeated ${dupes.join(', ')}`);
    const indexed = new Set([...words(text['name.txt'] ?? ''), ...words(text['subtitle.txt'] ?? '')]);
    const wasted = lower.filter((k) => indexed.has(k));
    if (wasted.length) problems.push(`${locale}/keywords.txt: already in name or subtitle: ${wasted.join(', ')}`);
    rows.push(`     ${`${locale}/keywords.txt`.padEnd(30)} ${list.length} keywords`);
  }

  const urlsPath = join(dir, 'urls.txt');
  if (!existsSync(urlsPath)) problems.push(`${locale}/urls.txt: missing`);
  else {
    const urls = read(urlsPath);
    for (const name of URL_LINES) {
      const m = new RegExp(`^${name}: (https://\\S+)$`, 'm').exec(urls);
      if (!m) problems.push(`${locale}/urls.txt: no https "${name}" line`);
    }
    rows.push(`ok   ${`${locale}/urls.txt`.padEnd(30)} ${URL_LINES.length} URLs`);
  }
}
for (const [file, limit] of Object.entries(SHARED)) check(file, join(ROOT, file), limit);

console.log(`App Store metadata (${locales.join(', ')})`);
for (const row of rows) console.log(row);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const p of problems) console.error(`- ${p}`);
  process.exit(1);
}
console.log('\nAll fields within App Store Connect limits.');
