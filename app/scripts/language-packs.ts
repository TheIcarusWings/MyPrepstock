// SPDX-License-Identifier: GPL-3.0-only
// Language packs (docs/architecture.md 14.1): which languages a build offers, and how the files of
// the languages beyond en and pt-PT reach the app.
//
// - `VITE_LANGS` ("en,pt-PT,de" or "all"; default en,pt-PT) picks the languages a build offers. A
//   production build (not the test-flag build) also drops every locale still marked
//   `"_status": "untranslated"`, so a store build never shows English under another language's name.
// - The result is injected as `__MP_LANGUAGES__`, with each locale's status as
//   `__MP_LANGUAGE_STATUS__` (i18n/languages.ts reads both).
// - en and pt-PT are imported by i18n/index.ts and precached. Every other offered language is served
//   by the virtual module `virtual:mp-language-packs`: one hashed JSON file per namespace under
//   `assets/i18n/<lang>/`, fetched when that language is chosen and kept in a runtime cache, never in
//   the PWA precache. Under Vitest the module inlines the data of every locale instead (no fetch).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import {
  LANGUAGE_CODES,
  parseLanguageList,
  SHIPPED_LANGUAGES,
  type Language,
} from '../src/domain/languages.ts';

export const PACKS_MODULE = 'virtual:mp-language-packs';
const RESOLVED = `\0${PACKS_MODULE}`;

export type LanguageStatus = 'translated' | 'untranslated';

/** Namespace files of one locale folder (empty when the folder does not exist yet). */
export function localeNamespaces(localesDir: string, language: string): string[] {
  const dir = join(localesDir, language);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .sort();
}

/**
 * A locale is untranslated while any of its files carries `"_status": "untranslated"` (the English
 * placeholder copies T31 created), or while its folder is missing.
 */
export function localeStatus(localesDir: string, language: string): LanguageStatus {
  const namespaces = localeNamespaces(localesDir, language);
  if (namespaces.length === 0) return 'untranslated';
  for (const ns of namespaces) {
    const data = JSON.parse(readFileSync(join(localesDir, language, `${ns}.json`), 'utf-8')) as {
      _status?: unknown;
    };
    if (data._status === 'untranslated') return 'untranslated';
  }
  return 'translated';
}

/** The languages a build offers, given `VITE_LANGS`, the locale statuses and the kind of build. */
export function offeredLanguages(
  spec: string | undefined,
  status: Record<Language, LanguageStatus>,
  storeBuild: boolean,
): { offered: Language[]; dropped: Language[] } {
  const listed = parseLanguageList(spec);
  if (!storeBuild) return { offered: listed, dropped: [] };
  return {
    offered: listed.filter((l) => status[l] === 'translated'),
    dropped: listed.filter((l) => status[l] !== 'translated'),
  };
}

/** Published path of an emitted locale file, or null for any other asset. */
export function languageAssetName(originalFileName: string): string | null {
  const locale = /\/i18n\/locales\/([^/]+)\/[^/]+\.json$/.exec(originalFileName);
  if (locale) return `assets/i18n/${locale[1]}/[name]-[hash][extname]`;
  // The Cyrillic cut of the PDF font: only a Russian sheet needs it.
  if (/\/pdf\/fonts\/[^/]+-cyrillic\.ttf$/.test(originalFileName))
    return 'assets/i18n/ru/[name]-[hash][extname]';
  return null;
}

/** Files besides the namespaces that a language needs offline: the Cyrillic cut of the PDF font. */
function extraFiles(pdfFontsDir: string, language: Language): string[] {
  if (language !== 'ru' || !existsSync(pdfFontsDir)) return [];
  return readdirSync(pdfFontsDir)
    .filter((f) => f.endsWith('-cyrillic.ttf'))
    .sort()
    .map((f) => join(pdfFontsDir, f).replace(/\\/g, '/'));
}

export function languagePacks(options: { localesDir: string; pdfFontsDir: string }): Plugin {
  const { localesDir, pdfFontsDir } = options;
  let packLanguages: Language[] = [];
  let inline = false;

  return {
    name: 'mp-language-packs',
    config(_config, { command, mode }) {
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      inline = Boolean(process.env['VITEST']);
      const status = Object.fromEntries(
        LANGUAGE_CODES.map((l) => [l, localeStatus(localesDir, l)]),
      ) as Record<Language, LanguageStatus>;
      const storeBuild =
        command === 'build' && mode === 'production' && env['VITE_TEST_FLAGS'] !== '1';
      const { offered, dropped } = offeredLanguages(env['VITE_LANGS'], status, storeBuild);
      if (dropped.length > 0)
        console.warn(
          `[mp-language-packs] VITE_LANGS lists untranslated languages, left out of this production build: ${dropped.join(', ')}`,
        );
      const extra = (l: Language) => !SHIPPED_LANGUAGES.includes(l);
      // Tests get every locale's data inline; builds and the dev server only the offered languages.
      packLanguages = inline
        ? LANGUAGE_CODES.filter((l) => extra(l) && localeNamespaces(localesDir, l).length > 0)
        : offered.filter(extra);
      return {
        define: {
          __MP_LANGUAGES__: JSON.stringify(offered),
          __MP_LANGUAGE_STATUS__: JSON.stringify(status),
        },
      };
    },
    resolveId(id) {
      return id === PACKS_MODULE ? RESOLVED : undefined;
    },
    load(id) {
      if (id !== RESOLVED) return undefined;
      const imports: string[] = [];
      const entries: string[] = [];
      const fileEntries: string[] = [];
      let n = 0;
      for (const language of packLanguages) {
        const fields: string[] = [];
        for (const ns of localeNamespaces(localesDir, language)) {
          const file = join(localesDir, language, `${ns}.json`).replace(/\\/g, '/');
          const name = `p${n++}`;
          imports.push(`import ${name} from ${JSON.stringify(inline ? file : `${file}?url`)};`);
          fields.push(`${JSON.stringify(ns)}: ${name}`);
        }
        entries.push(`${JSON.stringify(language)}: { ${fields.join(', ')} }`);
        const extras = extraFiles(pdfFontsDir, language).map((file) => {
          const name = `f${n++}`;
          imports.push(`import ${name} from ${JSON.stringify(`${file}?url`)};`);
          return name;
        });
        if (extras.length > 0)
          fileEntries.push(`${JSON.stringify(language)}: [${extras.join(', ')}]`);
      }
      return [
        ...imports,
        `export const packs = { ${entries.join(', ')} };`,
        `export const files = { ${fileEntries.join(', ')} };`,
        `export const inline = ${inline};`,
      ].join('\n');
    },
  };
}
