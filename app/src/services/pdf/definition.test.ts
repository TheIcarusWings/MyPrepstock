// SPDX-License-Identifier: GPL-3.0-only
// The document definition of the inventory sheet (docs/architecture.md 10.6, 19 T19) for the canvas
// sample household: header lines, four location tables, status words, the essentials line, the
// footer. A pure function, so no rendering is needed here.
import type { Content, ContentTable, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import { sampleInput, tablesOf } from './testSample';

beforeAll(async () => {
  // Dates and numbers follow the device locale when it matches the language (14.4): pin en-GB.
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['pdf']);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

const text = (cell: TableCell | Content | undefined): string => {
  if (cell === undefined || cell === null) return '';
  if (typeof cell === 'string') return cell;
  if (typeof cell === 'number') return String(cell);
  if (Array.isArray(cell)) return cell.map(text).join('');
  if ('text' in cell) return text(cell.text as Content);
  return '';
};

/** The data rows of a location table (after the heading row and the column titles). */
const dataRows = (table: ContentTable) => table.table.body.slice(2);
const headingOf = (table: ContentTable) => text(table.table.body[0]?.[0]);

describe('inventory sheet definition (en, sample household, 24 Nov 2026)', () => {
  let def: TDocumentDefinitions;
  let content: Content[];
  let tables: ContentTable[];
  beforeAll(() => {
    def = buildInventoryDefinition(sampleInput('en'));
    content = def.content as Content[];
    tables = tablesOf(def.content);
  });

  it('is A4 portrait with 15 mm margins and 12 pt body text, light only', () => {
    expect(def.pageSize).toBe('A4');
    expect(def.pageOrientation).toBe('portrait');
    const margins = def.pageMargins as number[];
    expect(margins.slice(0, 3).every((m) => Math.abs(m - 42.52) < 0.1)).toBe(true);
    expect(def.defaultStyle?.fontSize).toBe(12);
    expect(def.background).toBeUndefined();
    // Only dark ink on the white page: no fill, no light text.
    const json = JSON.stringify(def.content) + JSON.stringify(def.defaultStyle);
    expect(json).not.toMatch(/fillColor|background/);
    const colours = new Set(json.match(/#[0-9a-fA-F]{6}/g));
    expect([...colours].every((c) => ['#111111', '#444444', '#777777'].includes(c))).toBe(true);
  });

  it('has the header lines of 10.6.1, exactly', () => {
    expect(text(content[0])).toBe('Emergency supplies inventory');
    expect(text(content[1])).toBe(
      'Household: 2 adults, 1 child, 1 dog · Target: 7 days · Printed 24 Nov 2026',
    );
    expect(text(content[2])).toBe(
      'Water 52.5 of 70 L (5.2 days) · Food 32,480 of 37,800 kcal (6.0 days) · 20 products, 25 batches',
    );
  });

  it('has the legend, with the middle threshold as the SOON window', () => {
    const legend = content[3] as ContentTable;
    expect(text(legend.table.body[0]?.[0])).toBe(
      'EXPIRED = past its date. SOON = within 30 days. Tick the box once you have seen the item and checked the quantity. Correct by hand, then update the app.',
    );
  });

  it('has four location tables in order, with 15 / 4 / 5 / 1 rows', () => {
    expect(tables.map(headingOf)).toEqual(['Pantry', 'Garage', 'Go bag', 'Bathroom']);
    expect(tables.map((t) => dataRows(t).length)).toEqual([15, 4, 5, 1]);
    for (const table of tables) {
      expect(table.table.headerRows).toBe(2);
      expect(table.table.body[1]?.map(text)).toEqual([
        'Item',
        'Qty',
        'Unit',
        'Expiry',
        'Status',
        'Check',
      ]);
    }
  });

  it('orders rows by due date, undated last, and words each cell as in the artboard', () => {
    const rows = (i: number) => dataRows(tables[i] as ContentTable).map((r) => r.map(text));
    const pantry = rows(0);
    expect(pantry[0]).toEqual(['Leite UHT meio-gordo 1 L', '2', 'cartons', '28 Nov 2026', 'SOON', '']);
    expect(pantry[1]).toEqual(['Bolachas Maria 200 g', '1', 'pack', '30 Nov 2026', 'SOON', '']);
    expect(pantry[14]).toEqual(['Mel 500 g', '1', 'jar', 'No expiry', '', '']);
    const garage = rows(1);
    expect(garage[0]).toEqual([
      'Jerrican 10 L (self-filled 12 Jun 2026)',
      '2',
      'containers',
      'Refill by 12 Dec 2026',
      'SOON',
      '',
    ]);
    expect(garage[3]).toEqual(['Gás para fogareiro 230 g', '2', 'cartridges', 'No expiry', '', '']);
    // A custom unit shows the user's label.
    expect(rows(2)[4]).toEqual(['Lanterna', '1', 'torch', 'No expiry', '', '']);
  });

  it('marks Paracetamol EXPIRED and exactly four rows SOON', () => {
    const all = tables.flatMap((t) => dataRows(t).map((r) => r.map(text)));
    const status = (row: string[]) => row[4];
    expect(all.filter((r) => status(r) === 'EXPIRED').map((r) => r[0])).toEqual([
      'Paracetamol 500 mg',
    ]);
    expect(all.filter((r) => status(r) === 'SOON').map((r) => r[0])).toEqual([
      'Leite UHT meio-gordo 1 L',
      'Bolachas Maria 200 g',
      'Barras de cereais',
      'Jerrican 10 L (self-filled 12 Jun 2026)',
    ]);
  });

  it('gives every row an empty box to tick', () => {
    for (const table of tables)
      for (const row of dataRows(table)) {
        const box = row[5] as { canvas?: Array<{ type: string }> };
        expect(box.canvas?.[0]?.type).toBe('rect');
      }
  });

  it('lists what is missing from the essentials checklist (the Portugal preset: 3 of 14 met)', () => {
    const title = content.find((n) => text(n) === 'Missing from the essentials checklist');
    expect(title).toBeDefined();
    const line = text(content[content.length - 1]);
    const missing = line.split(' · ');
    expect(missing).toHaveLength(11);
    expect(missing).toContain('Radio (0 of 1)');
    expect(missing).toContain('Whistle (0 of 1)');
    expect(missing).toContain('Change of clothes (0 of 3)');
    // Water and food are target lines: named, with no count.
    expect(missing).toContain('Water');
    expect(missing).not.toContain('Torch (1 of 1)');
    expect(missing.some((m) => m.startsWith('First-aid kit'))).toBe(false);
  });

  it('omits the missing line when nothing is missing', () => {
    const input = sampleInput('en');
    const links: Record<string, string> = { p_gas: 'radio', p_mel: 'hygiene', p_fosforos: 'documents' };
    const full = buildInventoryDefinition({
      ...input,
      snapshot: {
        ...input.snapshot,
        settings: { ...input.snapshot.settings, countryPresetId: 'custom', targetDays: 1 },
        products: input.snapshot.products.map((p) =>
          p.id in links ? { ...p, essentialId: links[p.id] as string } : p,
        ),
      },
    });
    expect((full.content as Content[]).map(text)).not.toContain(
      'Missing from the essentials checklist',
    );
  });

  it('matches the recorded outline of the whole sheet', () => {
    const outline = content.flatMap((node) => {
      if (typeof node === 'object' && 'table' in node && node.table?.headerRows === 2)
        return node.table.body.map((row) => row.map(text).join(' | '));
      return [text(node)];
    });
    expect(outline.join('\n')).toMatchSnapshot();
  });

  it('has the footer on every page, with the page count', () => {
    const footer = def.footer as (page: number, count: number) => Content;
    const col = (page: number, count: number) =>
      ((footer(page, count) as { columns: Content[] }).columns as Content[]).map(text);
    expect(col(1, 2)).toEqual([
      'Made with MyPrepstock on this phone. Product names from Open Food Facts (ODbL).',
      'Page 1 of 2',
    ]);
    expect(col(2, 2)[1]).toBe('Page 2 of 2');
  });
});

describe('inventory sheet definition (pt-PT)', () => {
  it('is written in Portuguese with its number and date formats', async () => {
    await setLanguage('pt-PT');
    const def = buildInventoryDefinition(sampleInput('pt-PT'));
    const content = def.content as Content[];
    expect(text(content[0])).toBe('Inventário de mantimentos de emergência');
    expect(text(content[1])).toBe(
      'Agregado: 2 adultos, 1 criança, 1 cão · Objetivo: 7 dias · Impresso em 24 nov. 2026',
    );
    // Thousands are grouped with a no-break space; compare with plain spaces.
    expect(text(content[2]).replace(/[\u00a0\u202f]/g, ' ')).toBe(
      'Água 52,5 de 70 L (5,2 dias) · Comida 32 480 de 37 800 kcal (6,0 dias) · 20 produtos, 25 lotes',
    );
    const tables = tablesOf(def.content);
    expect(tables.map(headingOf)).toEqual(['Despensa', 'Garagem', 'Mochila de emergência', 'Casa de banho']);
    expect(dataRows(tables[0] as ContentTable)[0]?.map(text)[4]).toBe('A VENCER');
    await setLanguage('en');
  });
});
