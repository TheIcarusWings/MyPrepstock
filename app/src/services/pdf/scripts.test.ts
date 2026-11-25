// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The sheet in other scripts (docs/architecture.md 10.6, 14.1, T31): the Latin cut covers Polish,
// the Cyrillic cut (a language-pack file of ru) covers Russian and still the Latin text, and a
// Japanese or Chinese sheet is the same definition written out as print-styled HTML.
import { readFileSync } from 'node:fs';
import * as fontkit from 'fontkit';
import type { Content, ContentTable } from 'pdfmake/interfaces';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import { sheetHtml } from './printHtml';
import { renderPdfBytes } from './render';
import { sampleInput } from './testSample';

beforeAll(async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['pdf']);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

const fontFile = (file: string) => new URL(`./fonts/${file}`, import.meta.url);
const fontOf = (file: string) => fontkit.create(readFileSync(fontFile(file)));
const missingIn = (file: string, text: string) => {
  const font = fontOf(file);
  return [...new Set(text)].filter(
    (ch) => /\S/.test(ch) && !font.hasGlyphForCodePoint(ch.codePointAt(0) ?? 0),
  );
};

const POLISH = 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ Woda butelkowana, Zapałki, Żywność, Gaśnica';
const RUSSIAN =
  'абвгдеёжзийклмнопрстуфхцчшщъыьэюяАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ № Вода питьевая, Спички';

describe('PDF fonts by script', () => {
  it('the Latin cut draws Polish', () => {
    for (const file of ['Roboto-Regular-latin.ttf', 'Roboto-Medium-latin.ttf'])
      expect(missingIn(file, POLISH), file).toEqual([]);
  });

  it('the Cyrillic cut draws Russian and keeps every Latin character of the Latin cut', () => {
    for (const weight of ['Regular', 'Medium']) {
      const file = `Roboto-${weight}-cyrillic.ttf`;
      expect(missingIn(file, RUSSIAN), file).toEqual([]);
      expect(missingIn(file, POLISH), file).toEqual([]);
      expect(
        missingIn(file, 'MyPrepstock · Open Food Facts (ODbL) 0123456789 – € …'),
        file,
      ).toEqual([]);
    }
  });

  it('renders a Russian sheet with the Cyrillic cut (read here, fetched in the app)', async () => {
    const def = buildInventoryDefinition(sampleInput('en'));
    def.content = [{ text: 'Запасы на случай чрезвычайных ситуаций' }, ...[def.content].flat()];
    const read = vi.fn(async (name: string) => new Uint8Array(readFileSync(fontFile(name))));
    const bytes = await renderPdfBytes(def, { cyrillic: true, readFont: read });
    expect(Buffer.from(bytes).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(read).toHaveBeenCalledWith('Roboto-Regular-cyrillic.ttf');
    expect(read).toHaveBeenCalledWith('Roboto-Medium-cyrillic.ttf');
    // The embedded font is the Cyrillic cut (subset names carry the original family).
    expect(Buffer.from(bytes).toString('latin1')).toMatch(/\/FontFile2/);
  });
});

describe('the CJK print path', () => {
  it('writes the same content as the PDF definition: header, legend, tables, footer', () => {
    const def = buildInventoryDefinition(sampleInput('en'));
    const { html } = sheetHtml(def, 'ja-JP');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="ja-JP">');
    expect(html).toContain('<h1>Emergency supplies inventory</h1>');
    expect(html).toMatch(/<div class="legend"><strong>EXPIRED<\/strong> = past its date\./);
    // One table per location, with the location and the column titles in <thead> (repeated on
    // every printed page), and a tick box per batch row.
    const tables = html.match(/<table>/g) ?? [];
    const pdfTables = ([def.content].flat() as Content[]).filter(
      (c): c is ContentTable => typeof c === 'object' && 'table' in c,
    );
    expect(tables.length).toBe(pdfTables.length - 1); // the legend is a box, not a table
    expect(html).toMatch(
      /<thead><tr><th colspan="6" class="loc">[^<]+<\/th><\/tr><tr><th>Item<\/th>/,
    );
    const rows = pdfTables.slice(1).reduce((sum, t) => sum + t.table.body.length - 2, 0);
    expect(html.match(/class="box"/g)?.length).toBe(rows);
    expect(html).toContain('EXPIRED');
    expect(html).toContain('Missing from the essentials checklist');
    // The footer: text once, page numbers as an @page margin box with CSS counters.
    expect(html).toContain(
      'Made with MyPrepstock on this phone. Product names from Open Food Facts (ODbL).',
    );
    expect(html).toContain(
      '@bottom-right { content: "Page " counter(page) " of " counter(pages) "";',
    );
    // Japanese system fonts, nothing loaded, no script.
    expect(html).toContain("'Hiragino Sans'");
    expect(html).not.toMatch(/<script|<link|@import|url\(/);
  });

  it('escapes text and picks the Chinese font stack for zh-Hans', () => {
    const def = buildInventoryDefinition(sampleInput('en'));
    def.content = [{ text: '<b>"x" & y</b>', style: 'h1' }];
    const { html } = sheetHtml(def, 'zh-Hans-CN');
    expect(html).toContain('<h1>&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;</h1>');
    expect(html).toContain("'PingFang SC'");
    expect(html).not.toContain("'Hiragino Sans'");
  });
});
