// SPDX-License-Identifier: GPL-3.0-only
// Placeholder locales (docs/architecture.md 14.5): every language of the locale model gets every
// namespace file. A missing file, or one still marked `"_status": "untranslated"`, is (re)written as
// a copy of the en file with that marker as its first key, so the app runs in the language (showing
// English) and the translator (T32) knows what is left. Translated files are never touched.
//
//   npm run i18n:placeholders            write the copies
//   npm run i18n:placeholders -- --check exit 1 if a copy is missing or out of date (CI)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LOCALES = fileURLToPath(new URL('../src/i18n/locales/', import.meta.url));
/** domain/languages.ts LANGUAGE_CODES minus en and pt-PT. */
const PACK_LANGUAGES = ['es', 'fr', 'de', 'it', 'pl', 'ru', 'ja', 'zh-Hans'];
const MARKER = '  "_status": "untranslated",\n';

/** The en file's text with the marker inserted after its opening brace (en formatting kept). */
export function placeholderOf(enText) {
  if (!enText.startsWith('{\n')) throw new Error('en locale files start with "{" on its own line');
  return `{\n${MARKER}${enText.slice(2)}`;
}

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  const namespaces = readdirSync(`${LOCALES}en`).filter((f) => f.endsWith('.json'));
  for (const language of PACK_LANGUAGES) {
    mkdirSync(`${LOCALES}${language}`, { recursive: true });
    for (const file of namespaces) {
      const target = `${LOCALES}${language}/${file}`;
      const wanted = placeholderOf(readFileSync(`${LOCALES}en/${file}`, 'utf-8'));
      if (existsSync(target)) {
        const current = readFileSync(target, 'utf-8');
        if (JSON.parse(current)._status !== 'untranslated' || current === wanted) continue;
      }
      stale.push(`${language}/${file}`);
      if (!check) writeFileSync(target, wanted);
    }
  }
  if (check && stale.length > 0) {
    console.error(
      `Placeholder locales out of date (run npm run i18n:placeholders): ${stale.join(', ')}`,
    );
    process.exit(1);
  }
  console.log(`${check ? 'Out of date' : 'Written'}: ${stale.length} file(s).`);
}

main();
