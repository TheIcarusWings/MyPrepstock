// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the go-bag fixture (docs/design/go-bag.md Appendix B): Appendix A with the canvas
// go-bag of row "Home and go-bag", 24 Nov 2026. The home totals stay 52,500 ml and 32,480 kcal.
// The mass of Barras energéticas is fixture data; 225 kcal is the canvas figure.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { Batch, Location, Product, Settings } from '../../src/domain/types';
import {
  makeBatch,
  makeProduct,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProducts,
  sampleSettings,
  SAMPLE_TODAY,
} from './sample-household';

export { SAMPLE_TODAY };

/** The Portugal preset: its kit is the 11-line ANEPC list (G 3.5). */
export const bagSettings: Settings = { ...sampleSettings, countryPresetId: 'pt' };

export const bagLocations: Location[] = sampleLocations.map((l) =>
  l.id === 'loc_go_bag'
    ? {
        ...l,
        isBag: true,
        bagType: 'home',
        keptIn: 'Hall, by the front door',
        targetHours: 72,
        people: null,
        includePets: false,
        countsTowardHome: true,
        checklist: 'preset',
      }
    : { ...l },
);

const CREATED = '2026-09-12T10:00:00.000Z';

export const bagProducts: Product[] = [
  ...sampleProducts
    .filter((p) => p.id !== 'p_agua5')
    .map((p) => ({ ...p })),
  makeProduct('p_barras_energ', { name: 'Barras energéticas 50 g', categoryId: 'cat_food', unit: 'bar', massG: 50, kcalPerUnit: 225 }),
  makeProduct('p_copias', { name: 'Cópias de documentos', categoryId: 'cat_tools_other', unit: 'unit', essentialId: 'documents' }),
];

const month = (productId: string, id: string, locationId: string, quantity: number, expiryDate: string): Batch =>
  makeBatch(id, { productId, locationId, quantity, expiryDate, expiryPrecision: 'month', createdAt: CREATED, updatedAt: CREATED });

export const bagBatches: Batch[] = [
  ...sampleBatches
    .filter((b) => b.id !== 'b_agua05' && b.id !== 'b_agua5')
    .map((b) => {
      if (b.id === 'b_leite_b') return { ...b, quantity: 2 };
      if (b.id === 'b_bolachas_b') return { ...b, quantity: 1 };
      if (b.id === 'b_fosforos') return { ...b, locationId: 'loc_pantry' };
      return { ...b };
    }),
  month('p_agua05', 'b_agua05_pantry', 'loc_pantry', 5, '2027-06-30'),
  month('p_agua05', 'b_agua05_bag', 'loc_go_bag', 6, '2027-06-30'),
  makeBatch('b_barras_energ', { productId: 'p_barras_energ', locationId: 'loc_go_bag', quantity: 12, expiryDate: '2026-12-20', expiryPrecision: 'day' }),
  makeBatch('b_copias', { productId: 'p_copias', locationId: 'loc_go_bag', quantity: 1 }),
];

export const sampleBagData = {
  today: SAMPLE_TODAY,
  household: sampleHousehold,
  pets: samplePets,
  settings: bagSettings,
  categories: sampleCategories,
  locations: bagLocations,
  products: bagProducts,
  batches: bagBatches,
};

/** The fixture as export data (onboarding done), for the data-layer and e2e tests. */
export function sampleBagExportData() {
  return structuredClone({
    household: [sampleHousehold],
    pets: samplePets,
    settings: [{ ...bagSettings, onboardingCompletedAt: '2026-09-12T10:00:00.000Z' }],
    categories: sampleCategories,
    locations: bagLocations,
    products: bagProducts,
    batches: bagBatches,
    stockEvents: [],
    kitReviews: [],
    labelCorrections: [],
    shoppingItems: [],
  });
}
