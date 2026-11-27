// SPDX-License-Identifier: GPL-3.0-only
// Inventory and the label check / batches (docs/design/label-check.md §3.6, §6.4): the "Not checked
// yet" filter (food, water and pet food only; never a self-filled container; no row badge), its
// `?filter=notChecked` link, and the distinct dates of a row ("3 dates · first Mar 2028").
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '../../../i18n';
import {
  makeBatch,
  sampleBatches,
  sampleCategories,
  sampleProducts,
  sampleSettings,
  SAMPLE_TODAY,
} from '../../../../tests/fixtures/sample-household';
import { datesText } from './dates';
import { activeFilterCount, buildRows, DEFAULT_FILTERS, filterRows, filtersFromQuery } from './model';

beforeAll(() => initI18n('en'));

const input = { products: sampleProducts, batches: sampleBatches, categories: sampleCategories, settings: sampleSettings, today: SAMPLE_TODAY };
const rowOf = (rows: ReturnType<typeof buildRows>, id: string) => rows.find((r) => r.product.id === id)!;

describe('"Not checked yet" (owner decision 5)', () => {
  it('lists unchecked food, water and pet food; not other roles, not self-filled containers', () => {
    const rows = buildRows(input);
    const listed = filterRows(rows, { ...DEFAULT_FILTERS, notChecked: true }).map((r) => r.product.id);
    expect(listed).toContain('p_agua15');
    expect(listed).toContain('p_atum');
    expect(listed).not.toContain('p_paracetamol');
    expect(listed).not.toContain('p_jerrican');
    const checked = buildRows({ ...input, products: sampleProducts.map((p) => (p.id === 'p_atum' ? { ...p, checkedAt: '2026-11-24T09:00:00.000Z' } : p)) });
    expect(filterRows(checked, { ...DEFAULT_FILTERS, notChecked: true }).map((r) => r.product.id)).not.toContain('p_atum');
  });
  it('is a sheet filter with its own link', () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, notChecked: true })).toBe(1);
    expect(filtersFromQuery('?filter=notChecked', DEFAULT_FILTERS)).toMatchObject({ notChecked: true, toComplete: false });
  });
});

describe('several dates on a row (§6.4)', () => {
  it('counts distinct due dates: places do not matter, no expiry counts as one date', () => {
    const rows = buildRows(input);
    expect(rowOf(rows, 'p_agua15').dates).toBe(2);
    expect(rowOf(rows, 'p_atum').dates).toBe(1);
    const extra = [
      ...sampleBatches,
      makeBatch('b_atum_2', { productId: 'p_atum', locationId: 'loc_garage', quantity: 2, expiryDate: '2029-09-30', expiryPrecision: 'month' }),
      makeBatch('b_atum_3', { productId: 'p_atum', locationId: 'loc_garage', quantity: 2, expiryDate: '2028-03-31', expiryPrecision: 'month' }),
      makeBatch('b_atum_4', { productId: 'p_atum', locationId: 'loc_pantry', quantity: 1 }),
    ];
    const atum = rowOf(buildRows({ ...input, batches: extra }), 'p_atum');
    expect(atum.dates).toBe(3);
    expect(datesText(atum)).toBe('3 dates · first Mar 2028');
  });
});
