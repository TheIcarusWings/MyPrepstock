// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// i18n parity (docs/architecture.md 14.5): en and pt-PT have the same files, the same keys and the
// same ICU argument names in every message.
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
export function parityProblems(en: Record<string, string>, pt: Record<string, string>): string[] {
  const problems: string[] = [];
  const missing = Object.keys(en).filter((k) => !(k in pt));
  const extra = Object.keys(pt).filter((k) => !(k in en));
  if (missing.length) problems.push(`missing in pt-PT: ${missing.join(', ')}`);
  if (extra.length) problems.push(`extra in pt-PT: ${extra.join(', ')}`);
  for (const key of Object.keys(en)) {
    const a = icuArgs(en[key]!);
    const b = icuArgs(pt[key] ?? '');
    if (key in pt && a.join() !== b.join())
      problems.push(`${key}: arguments ${a.join()} vs ${b.join()}`);
  }
  return problems;
}

describe('i18n parity en / pt-PT', () => {
  it('has the same namespace files', () => {
    expect(files('pt-PT')).toEqual(files('en'));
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
      const pt = flatten(load('pt-PT', file));

      it('has the same keys and the same ICU arguments in every message', () => {
        expect(parityProblems(en, pt)).toEqual([]);
      });

      it('has no empty messages', () => {
        for (const [key, message] of [...Object.entries(en), ...Object.entries(pt)]) {
          expect(message.trim(), key).not.toBe('');
        }
      });
    });
  }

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
