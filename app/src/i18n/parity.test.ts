// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// i18n parity (docs/architecture.md 14.5): every translated locale (en, pt-PT, and each language
// whose files no longer carry `"_status": "untranslated"`) has the same files, the same keys and the
// same ICU argument names in every message as en. Untranslated locales (English placeholders, T32)
// are reported, not failed.
import { readdirSync, readFileSync } from 'node:fs';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';

const LOCALES = new URL('./locales/', import.meta.url);
const files = (lang: string) =>
  readdirSync(new URL(`${lang}/`, LOCALES))
    .filter((f) => f.endsWith('.json'))
    .sort();
const load = (lang: string, file: string) =>
  JSON.parse(readFileSync(new URL(`${lang}/${file}`, LOCALES), 'utf-8')) as Record<string, unknown>;

/** Flattens nested JSON to `a.b.c` -> message. */
function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else if (value && typeof value === 'object')
      Object.assign(out, flatten(value as Record<string, unknown>, path));
    else throw new Error(`${path}: only strings and objects are allowed`);
  }
  return out;
}

/** The sorted set of argument names used by an ICU message. */
export function icuArgs(message: string): string[] {
  const names = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const el of elements) {
      switch (el.type) {
        case TYPE.argument:
        case TYPE.number:
        case TYPE.date:
        case TYPE.time:
          names.add(el.value);
          break;
        case TYPE.select:
        case TYPE.plural:
          names.add(el.value);
          for (const option of Object.values(el.options)) walk(option.value);
          break;
        case TYPE.tag:
          walk(el.children);
          break;
        default:
          break;
      }
    }
  };
  walk(parse(message));
  return [...names].sort();
}

/** Human-readable differences between two flattened locales (empty = in parity). */
export function parityProblems(
  en: Record<string, string>,
  pt: Record<string, string>,
  name = 'pt-PT',
): string[] {
  const problems: string[] = [];
  const missing = Object.keys(en).filter((k) => !(k in pt));
  const extra = Object.keys(pt).filter((k) => !(k in en));
  if (missing.length) problems.push(`missing in ${name}: ${missing.join(', ')}`);
  if (extra.length) problems.push(`extra in ${name}: ${extra.join(', ')}`);
  for (const key of Object.keys(en)) {
    const a = icuArgs(en[key]!);
    const b = icuArgs(pt[key] ?? '');
    if (key in pt && a.join() !== b.join())
      problems.push(`${key}: arguments ${a.join()} vs ${b.join()}`);
  }
  return problems;
}

/** The locale folders, en first. */
const LANGS = readdirSync(LOCALES, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)));

/** A file's messages without the `_status` marker of placeholder files. */
function messages(lang: string, file: string): Record<string, string> {
  const { _status: _ignored, ...rest } = load(lang, file);
  return flatten(rest);
}

/** Translated unless any of its files still says `"_status": "untranslated"`. */
function isTranslated(lang: string): boolean {
  return files(lang).every((f) => load(lang, f)['_status'] !== 'untranslated');
}

const TRANSLATED = LANGS.filter((l) => l !== 'en' && isTranslated(l));
const UNTRANSLATED = LANGS.filter((l) => !isTranslated(l));

describe('i18n locales', () => {
  it('has en, pt-PT and the eight T31 languages', () => {
    expect(LANGS).toEqual(
      expect.arrayContaining(['en', 'pt-PT', 'es', 'fr', 'de', 'it', 'pl', 'ru', 'ja', 'zh-Hans']),
    );
    expect(TRANSLATED).toContain('pt-PT');
  });

  it('reports the untranslated locales (not a failure)', () => {
    const report = UNTRANSLATED.map((lang) => {
      const keys = files('en').reduce(
        (sum, f) => sum + Object.keys(flatten(load('en', f))).length,
        0,
      );
      return `${lang}: untranslated (${files(lang).length} files, ${keys} en keys to translate)`;
    });
    if (report.length > 0) console.info(`[i18n] ${report.join('; ')}`);
    expect(UNTRANSLATED).not.toContain('en');
  });

  for (const lang of UNTRANSLATED) {
    it(`${lang} (untranslated) has every en namespace and valid ICU messages`, () => {
      expect(files(lang)).toEqual(files('en'));
      for (const file of files(lang)) {
        const problems = parityProblems(flatten(load('en', file)), messages(lang, file), lang);
        if (problems.length > 0) console.info(`[i18n] ${lang}/${file}: ${problems.join('; ')}`);
        for (const message of Object.values(messages(lang, file)))
          expect(() => icuArgs(message)).not.toThrow();
      }
    });
  }
});

for (const lang of TRANSLATED)
  describe(`i18n parity en / ${lang}`, () => {
    it('has the same namespace files', () => {
      expect(files(lang)).toEqual(files('en'));
      expect(files('en')).toEqual(
        expect.arrayContaining([
          'common.json',
          'units.json',
          'categories.json',
          'locations.json',
          'illustrations.json',
        ]),
      );
    });

    for (const file of files('en')) {
      describe(file, () => {
        const en = flatten(load('en', file));
        const pt = messages(lang, file);

        it('has the same keys and the same ICU arguments in every message', () => {
          expect(parityProblems(en, pt, lang)).toEqual([]);
        });

        it('has no empty messages', () => {
          for (const [key, message] of [...Object.entries(en), ...Object.entries(pt)]) {
            expect(message.trim(), key).not.toBe('');
          }
        });
      });
    }
  });

describe('i18n parity self-test', () => {
  it('the comparison detects missing keys and changed arguments (self-test)', () => {
    expect(icuArgs('{count, plural, one {# box} other {# boxes}} in {place}')).toEqual([
      'count',
      'place',
    ]);
    const en = { a: '{n, plural, one {# box} other {# boxes}}', b: 'Hello {name}' };
    expect(
      parityProblems(en, { a: '{n, plural, one {# caixa} other {# caixas}}', b: 'Olá {name}' }),
    ).toEqual([]);
    expect(parityProblems(en, { a: 'caixas', b: 'Olá {nome}' })).toEqual([
      'a: arguments n vs ',
      'b: arguments name vs nome',
    ]);
    expect(parityProblems(en, { a: en.a })).toEqual(['missing in pt-PT: b']);
  });
});
