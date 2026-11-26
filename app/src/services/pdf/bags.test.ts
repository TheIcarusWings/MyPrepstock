// SPDX-License-Identifier: GPL-3.0-only
// The printed sheet with a go-bag (docs/design/go-bag.md G 9) for fixture B: the bag header line,
// the bag table heading, the bag kit gaps, and the tables 16 / 4 / 6 / 1 in location order.
import type { Content, ContentTable, TableCell } from 'pdfmake/interfaces';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { sampleBagData } from '../../../tests/fixtures/sample-household-bag';
import { bagLines, buildInventoryDefinition, headerLines, type SheetInput } from './definition';
import { tablesOf } from './testSample';

beforeAll(async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['pdf']);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

const input: SheetInput = {
  snapshot: { ...sampleBagData, settings: { ...sampleBagData.settings, language: 'en' } },
  today: sampleBagData.today,
  now: new Date('2026-11-24T10:00:00.000Z'),
  language: 'en',
};

const text = (cell: TableCell | Content | undefined): string => {
  if (cell === undefined || cell === null) return '';
  if (typeof cell === 'string') return cell;
  if (typeof cell === 'number') return String(cell);
  if (Array.isArray(cell)) return cell.map(text).join('');
  if ('text' in cell) return text(cell.text as Content);
  return '';
};

describe('print sheet with a go-bag (G 9)', () => {
  it('line 2 uses home-counted figures; a line per bag follows', () => {
    expect(headerLines(input).cover).toBe('Water 52.5 of 70 L (5.2 days) · Food 32,480 of 37,800 kcal (6.0 days) · 21 products, 27 batches');
    const [bag] = bagLines(input);
    expect(bag?.header).toBe('Go bag: 8 of 72 hours · Water 3 of 27 L · Food 2,700 of 16,200 kcal · Kit 3 of 11');
  });

  it('one table per location in sortOrder, the bag heading with its place, 16 / 4 / 6 / 1 rows', () => {
    const tables: ContentTable[] = tablesOf(buildInventoryDefinition(input).content);
    expect(tables.map((t) => text(t.table.body[0]?.[0]))).toEqual(['Pantry', 'Garage', 'Go bag (bag) · Hall, by the front door', 'Bathroom']);
    expect(tables.map((t) => t.table.body.length - 2)).toEqual([16, 4, 6, 1]);
  });

  it('after the tables, the bag kit gaps', () => {
    const content = buildInventoryDefinition(input).content as Content[];
    const gaps = content.map((c) => text(c)).find((s) => s.startsWith('Missing from the Go bag kit'));
    expect(gaps).toBe(
      'Missing from the Go bag kit: Usual medication (0 of 1) · Personal hygiene products (0 of 1) · Change of clothes (0 of 3) · Radio (0 of 1) · Whistle (0 of 1) · Phone power bank (0 of 1) · Family and friends\' contacts (0 of 1) · Cash (0 of 1)',
    );
  });
});
