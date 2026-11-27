// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the store-screenshot household (`?seed=store`, scripts/store-screenshots.mjs): the
// go-bag fixture (sample-household-bag.ts) with the text a user would have typed (product names,
// the torch's unit, where the bag is kept) in the language of the screenshot set. The words live
// in names.json, one block per language, so they can be reviewed and corrected without touching
// code. The go-bag is one adult's bag and is mostly packed: some water, tuna and biscuits moved
// into it from the pantry, so the home totals stay those of the fixture (52,500 ml, 32,480 kcal).
// Only the Portuguese set uses the Portugal preset; the others use the neutral one.
// Test-flag builds only (src/devSeed.ts).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { Language } from '../../../src/domain/languages';
import { makeBatch } from '../sample-household';
import { sampleBagExportData } from '../sample-household-bag';
import names from './names.json';

export interface StoreNames {
  /** Product id → the name as typed in that language. */
  products: Record<string, string>;
  /** The custom unit of the torch ("1 torch"). */
  torchUnit: string;
  /** Where the go-bag is kept. */
  keptIn: string;
  /** The scanned water pack of the label-check screen, as Open Food Facts would list it. */
  scannedName: string;
  scannedQuantity: string;
}

export const STORE_NAMES: Record<Language, StoreNames> = names;

/** A barcode of the fake Open Food Facts transport: a six-pack of water named in the app language. */
export const STORE_WATER_PACK = '5601045399984';

/** The go-bag fixture as export data, named in `language` and with that app language stored. */
export function storeExportData(language: Language) {
  const text = STORE_NAMES[language];
  const data = sampleBagExportData();
  for (const product of data.products) {
    const name = text.products[product.id];
    if (name === undefined) throw new Error(`names.json (${language}) has no name for ${product.id}`);
    product.name = name;
    if (product.unitLabel !== null) product.unitLabel = text.torchUnit;
  }
  for (const location of data.locations) {
    if (!location.isBag) continue;
    location.keptIn = text.keptIn;
    location.people = { adults: 1, children: 0 };
  }
  // Packed from the pantry: 4 of the 6 bottles of mineral water, 4 of the 10 cans of tuna and the
  // newer pack of biscuits. Bag: 9 L of water (72 hours for one adult) and 4,500 kcal (54 hours).
  const batch = (id: string) => {
    const found = data.batches.find((b) => b.id === id);
    if (!found) throw new Error(`the go-bag fixture has no batch ${id}`);
    return found;
  };
  const water = batch('b_agua15_pantry');
  const tuna = batch('b_atum');
  water.quantity -= 4;
  tuna.quantity -= 4;
  batch('b_bolachas_b').locationId = 'loc_go_bag';
  data.batches.push(
    makeBatch('b_agua15_bag', { ...water, id: 'b_agua15_bag', locationId: 'loc_go_bag', quantity: 4, expiryDate: '2027-09-30' }),
    makeBatch('b_atum_bag', { ...tuna, id: 'b_atum_bag', locationId: 'loc_go_bag', quantity: 4 }),
  );
  // Portugal's preset (the ANEPC list) only where the set is Portuguese; elsewhere the neutral
  // "Custom" one, which has the same water and day targets and the same linked essentials.
  for (const settings of data.settings) {
    settings.language = language;
    settings.countryPresetId = language === 'pt-PT' ? 'pt' : 'custom';
  }
  return data;
}
