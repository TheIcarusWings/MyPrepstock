// SPDX-License-Identifier: GPL-3.0-only
// The printed shopping list (docs/design/shopping-list.md SL 10, SL 16 item 27): the A4 definition for
// the sample household, one table per aisle with Got · Item · Qty · Unit · Why, the inventory sheet's
// footer; and the HTML path that Japanese and Chinese print through.
import type { Content, ContentTable, TableCell } from 'pdfmake/interfaces';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { shoppingLines } from '../../domain/shopping';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { getPreset } from '../../presets';
import { sheetHtml } from './printHtml';
import { buildShoppingDefinition } from './shopping';
import { sampleInput, tablesOf } from './testSample';

beforeAll(async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['pdf', 'shopping']);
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

function input() {
  const base = sampleInput('en');
  const preset = getPreset('pt');
  const { lines } = shoppingLines({
    ...base.snapshot,
    essentials: preset.essentials,
    kit: preset.kit,
    addEvents: [],
    items: [],
    scope: { kind: 'all' },
    today: base.today,
  });
  return { ...base, lines };
}

describe('shopping list sheet (en, sample household, 24 Nov 2026)', () => {
  it('has the inventory sheet frame, the title and the lead line', () => {
    const def = buildShoppingDefinition(input());
    expect(def.pageSize).toBe('A4');
    expect(def.defaultStyle?.fontSize).toBe(12);
    const content = def.content as Content[];
    expect(text(content[0])).toBe('Shopping list');
    expect(text(content[1])).toBe('Household: 2 adults, 1 child, 1 dog · Target: 7 days · Printed 24 Nov 2026');
    expect(text(content[2])).toBe('11 lines to buy. Amounts are rounded up to whole packs of what you already stock.');
    const footer = (def.footer as (p: number, n: number) => Content)(1, 2);
    expect(JSON.stringify(footer)).toContain('Page 1 of 2');
  });

  it('one table per aisle in category order; Got · Item · Qty · Unit · Why; reasons in words', () => {
    const tables = tablesOf(buildShoppingDefinition(input()).content);
    expect(tables.map((t: ContentTable) => text(t.table.body[0]?.[0]))).toEqual([
      'Water',
      'Food',
      'Medicine & first aid',
      'Light & power',
      'Tools & other',
    ]);
    expect(tables[0]?.table.body[1]?.map(text)).toEqual(['Got', 'Item', 'Qty', 'Unit', 'Why']);
    const water = tables[0]?.table.body.slice(2).map((row) => row.slice(1).map(text));
    expect(water).toEqual([['Água mineral 1.5 L', '12', 'bottles', 'Water: 17.5 L short']]);
    const medicine = tables[2]?.table.body.slice(2).map((row) => row.slice(1).map(text));
    expect(medicine).toEqual([['Paracetamol 500 mg', '20', 'tablets', 'Replaces 20 that expired 31 Oct 2026']]);
    const food = tables[1]?.table.body.slice(2).map((row) => text(row[1]));
    expect(food).toEqual(['Arroz agulha 1 kg', 'Barras de cereais', 'Bolachas Maria 200 g', 'Leite UHT meio-gordo 1 L']);
    const tools = tables[4]?.table.body.slice(2).map((row) => text(row[4]));
    expect(tools?.every((w) => w === 'Checklist')).toBe(true);
    // Every row starts with the empty tick box.
    expect(tables.every((t) => t.table.body.slice(2).every((row) => typeof row[0] === 'object' && row[0] !== null && 'canvas' in row[0]))).toBe(true);
  });

  it('Japanese and Chinese print the same sheet as HTML, with tick boxes', async () => {
    await setLanguage('ja');
    await loadNamespaces(['pdf', 'shopping']);
    const def = buildShoppingDefinition({ ...input(), language: 'ja' });
    const { html } = sheetHtml(def, 'ja');
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('買い物リスト');
    expect(html).toContain('class="box"');
    expect(html).toContain('Água mineral 1.5 L');
    await setLanguage('en');
  });
});
