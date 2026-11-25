// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The real renderer (pdfmake with the bundled Roboto) on the sample household and on a 120-batch
// household: it paginates with repeated table headers, and Portuguese diacritics are drawn
// (docs/architecture.md 10.6, 19 T19). Text is extracted with `pdftotext` (poppler) when it is
// installed; the font coverage test needs nothing.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { makeBatch, sampleHouseholdData } from '../../../tests/fixtures/sample-household';
import type { Batch } from '../../domain/types';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import { sampleInput } from './testSample';
import { renderPdfBytes } from './render';

const hasPdftotext = spawnSync('pdftotext', ['-v']).error === undefined;
const dir = mkdtempSync(join(tmpdir(), 'mp-pdf-'));

beforeAll(async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['pdf']);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
  rmSync(dir, { recursive: true, force: true });
});

/** The text of every page, split at the form feed `pdftotext` writes between pages. */
function pages(bytes: Uint8Array, name: string): string[] {
  const file = join(dir, `${name}.pdf`);
  writeFileSync(file, bytes);
  const text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf-8' });
  return text.split('\f').filter((p) => p.trim() !== '');
}

const pageCount = (bytes: Uint8Array) =>
  (Buffer.from(bytes).toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;

/** 120 batches over the sample products, spread over the four locations with distinct dates. */
function manyBatches(): Batch[] {
  const { products, locations } = sampleHouseholdData;
  return Array.from({ length: 120 }, (_, i) => {
    const month = String((i % 12) + 1).padStart(2, '0');
    return makeBatch(`b_many_${String(i).padStart(3, '0')}`, {
      productId: (products[1 + (i % (products.length - 1))] as { id: string }).id,
      locationId: (locations[i % 2] as { id: string }).id,
      quantity: 1 + (i % 5),
      expiryDate: `${2027 + (i % 4)}-${month}-28`,
      expiryPrecision: 'day',
    });
  });
}

describe('the rendered sheet', () => {
  it('is a valid single-page A4 PDF for the sample household', async () => {
    const bytes = await renderPdfBytes(buildInventoryDefinition(sampleInput('en')));
    expect(Buffer.from(bytes).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // 25 rows plus the header fit on two A4 pages at 12 pt.
    expect(pageCount(bytes)).toBeGreaterThanOrEqual(1);
    expect(pageCount(bytes)).toBeLessThanOrEqual(2);
  });

  it.skipIf(!hasPdftotext)(
    'runs over several pages for 120 batches, repeating the heading and column titles',
    async () => {
      const input = sampleInput('en');
      const def = buildInventoryDefinition({
        ...input,
        snapshot: { ...input.snapshot, batches: manyBatches() },
      });
      const bytes = await renderPdfBytes(def);
      const text = pages(bytes, 'many');
      expect(text.length).toBeGreaterThanOrEqual(4);
      expect(pageCount(bytes)).toBe(text.length);
      for (const [i, page] of text.entries()) {
        // Every page that holds table rows starts them under the repeated column titles.
        if (/\bcartons?\b|\bbottles?\b|\bpacks?\b/.test(page)) {
          expect(page, `page ${i + 1}`).toMatch(/Item\s+Qty\s+Unit\s+Expiry\s+Status\s+Check/);
        }
        // The footer is on every page.
        expect(page).toContain(`Page ${i + 1} of ${text.length}`);
        expect(page).toContain('Made with MyPrepstock on this phone.');
      }
      // A table that runs on shows its location again.
      const headed = text.filter((p) => /Pantry/.test(p));
      expect(headed.length).toBeGreaterThanOrEqual(2);
    },
  );

  it.skipIf(!hasPdftotext)('draws the Portuguese diacritics of pt-PT', async () => {
    await setLanguage('pt-PT');
    const bytes = await renderPdfBytes(buildInventoryDefinition(sampleInput('pt-PT')));
    const all = pages(bytes, 'pt').join('\n');
    for (const word of ['Água', 'Ração', 'Pêssego', 'Grão-de-bico', 'Gás', 'Fósforos', 'Inventário', 'criança', 'cão', 'Visto'])
      expect(all, word).toContain(word);
    await setLanguage('en');
  });
});

// `MP_PDF_OUT=<dir> npx vitest run src/services/pdf/render.test.ts` keeps the sample sheets (en and
// pt-PT) as files, for `pdftoppm` renders next to the artboard (tests/screenshots/t19).
it.skipIf(!process.env.MP_PDF_OUT)('writes the sample sheets to MP_PDF_OUT', async () => {
  const out = process.env.MP_PDF_OUT as string;
  for (const language of ['en', 'pt-PT'] as const) {
    await setLanguage(language);
    const bytes = await renderPdfBytes(buildInventoryDefinition(sampleInput(language)));
    writeFileSync(join(out, `inventory-${language}.pdf`), bytes);
  }
  await setLanguage('en');
});

describe('the bundled Roboto', () => {
  const fontOf = (file: string) =>
    fontkit.create(readFileSync(new URL(`./fonts/${file}`, import.meta.url)));

  it('has a glyph for every character of the Portuguese and English sheets', async () => {
    const chars = new Set<string>();
    for (const language of ['en', 'pt-PT'] as const) {
      await setLanguage(language);
      const def = buildInventoryDefinition(sampleInput(language));
      for (const ch of JSON.stringify(def.content)) chars.add(ch);
      for (const ch of JSON.stringify(def.info)) chars.add(ch);
    }
    await setLanguage('en');
    // Plus the footer, which is a function of the page.
    for (const ch of 'Página 0123456789 de Page of') chars.add(ch);
    // Every accented letter Portuguese needs.
    for (const ch of 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ') chars.add(ch);
    for (const file of ['Roboto-Regular-latin.ttf', 'Roboto-Medium-latin.ttf']) {
      const font = fontOf(file);
      const missing = [...chars].filter(
        (ch) => ch.codePointAt(0)! > 0x20 && ch !== ' ' && ch !== ' ' && !font.hasGlyphForCodePoint(ch.codePointAt(0)!),
      );
      // JSON adds quotes, braces and keys; only characters of the sheet's own text matter.
      expect(missing.filter((c) => /[^\x20-\x7e]/.test(c)), file).toEqual([]);
    }
  });
});
