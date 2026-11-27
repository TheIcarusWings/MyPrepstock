// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The store-screenshot household (`?seed=store`): every language names every product, the home
// totals stay those of the go-bag fixture, and every screen has a caption in every language.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGE_CODES } from '../../src/domain/languages';
import { sampleBagExportData } from '../fixtures/sample-household-bag';
import { STORE_NAMES, storeExportData } from '../fixtures/store/store-household';

const captions = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../scripts/store-captions.json'), 'utf8'),
) as Record<string, Record<string, string>>;

describe('store-screenshot household', () => {
  it.each(LANGUAGE_CODES)('%s: names every product and keeps the quantities', (language) => {
    const data = storeExportData(language);
    const base = sampleBagExportData();
    expect(data.settings[0]?.language).toBe(language);
    expect(Object.keys(STORE_NAMES[language].products).sort()).toEqual(base.products.map((p) => p.id).sort());
    for (const product of data.products) expect(product.name.trim()).not.toBe('');
    const total = (batches: { productId: string; quantity: number }[]) => {
      const sums = new Map<string, number>();
      for (const b of batches) sums.set(b.productId, (sums.get(b.productId) ?? 0) + b.quantity);
      return sums;
    };
    expect(total(data.batches)).toEqual(total(base.batches));
  });

  it('names the products in the language of the set', () => {
    const kit = (language: (typeof LANGUAGE_CODES)[number]) =>
      storeExportData(language).products.find((p) => p.id === 'p_kit')?.name;
    expect(kit('en')).toBe('First aid kit');
    expect(kit('pt-PT')).toBe('Kit de primeiros socorros');
    expect(kit('de')).toBe('Erste-Hilfe-Set');
  });

  it('has the same six captions in every language', () => {
    const screens = Object.keys(captions['en'] ?? {}).sort();
    expect(screens).toHaveLength(6);
    for (const language of LANGUAGE_CODES) {
      expect(Object.keys(captions[language] ?? {}).sort(), language).toEqual(screens);
    }
  });
});
