// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the canvas sample household (architecture.md Appendix A), 24 Nov 2026.
// Values the canvas does not state (per-unit kcal of most foods) are fixture data chosen so the
// canvas totals hold; they are not nutrition facts.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import {
  DEFAULT_SETTINGS,
  HOUSEHOLD_ID,
  LOCATION_BAG_DEFAULTS,
  PET_DEFAULTS,
  SETTINGS_ID,
  type Batch,
  type Category,
  type Household,
  type Location,
  type Pet,
  type Product,
  type Settings,
} from '../../src/domain/types';

export const SAMPLE_TODAY = '2026-11-24';
const CREATED = '2026-09-12T10:00:00.000Z';
const SEED = '1970-01-01T00:00:00.000Z';

const sync = (id: string, createdAt = CREATED) => ({ id, createdAt, updatedAt: createdAt, deletedAt: null });

export const sampleHousehold: Household = { ...sync(HOUSEHOLD_ID), id: HOUSEHOLD_ID, adults: 2, children: 1 };

export const samplePets: Pet[] = [
  { ...sync('pet_dog'), type: 'dog', name: null, ...PET_DEFAULTS.dog, sortOrder: 0 },
];

export const sampleSettings: Settings = {
  ...sync(SETTINGS_ID),
  id: SETTINGS_ID,
  ...DEFAULT_SETTINGS,
  language: 'en',
  countryPresetId: 'custom',
};

const cat = (id: string, nameKey: string, role: Category['role'], illustrationId: Category['illustrationId'], sortOrder: number): Category => ({
  ...sync(id, SEED),
  builtIn: true,
  nameKey,
  name: null,
  role,
  illustrationId,
  sortOrder,
});

export const sampleCategories: Category[] = [
  cat('cat_water', 'water', 'water', 'bottledWater', 0),
  cat('cat_food', 'food', 'food', 'cans', 1),
  cat('cat_medicine', 'medicine', 'other', 'firstAidKit', 2),
  cat('cat_light_power', 'lightPower', 'other', 'headlamp', 3),
  cat('cat_fuel_cooking', 'fuelCooking', 'other', 'stove', 4),
  cat('cat_pets', 'pets', 'petFood', 'petFood', 5),
  cat('cat_tools_other', 'toolsOther', 'other', 'toolbox', 6),
];

const loc = (id: string, nameKey: string, sortOrder: number): Location => ({
  ...sync(id, SEED),
  nameKey,
  name: null,
  sortOrder,
  ...LOCATION_BAG_DEFAULTS,
});

export const sampleLocations: Location[] = [
  loc('loc_pantry', 'pantry', 0),
  loc('loc_garage', 'garage', 1),
  loc('loc_go_bag', 'goBag', 2),
  loc('loc_bathroom', 'bathroom', 3),
];

/**
 * Builds a product with the §8.9 defaults for unknown products. The label-check fields (schema
 * version 3) follow the values: a set size or energy is `off` for an Open Food Facts product, else
 * typed (`user`), unless `over` says otherwise; not checked.
 */
export function makeProduct(id: string, over: Partial<Product> & Pick<Product, 'name' | 'categoryId'>): Product {
  const base = makeProductV2(id, over);
  const source = base.source === 'off' ? ('off' as const) : ('user' as const);
  return {
    ...base,
    sizeSource: over.sizeSource !== undefined ? over.sizeSource : base.massG !== null || base.volumeMl !== null ? source : null,
    energySource:
      over.energySource !== undefined ? over.energySource : base.kcalPer100 !== null || base.kcalPerUnit !== null ? source : null,
    massKind: over.massKind ?? null,
    checkedAt: over.checkedAt ?? null,
    dismissedFlags: over.dismissedFlags ?? [],
  };
}

function makeProductV2(
  id: string,
  over: Partial<Product> & Pick<Product, 'name' | 'categoryId'>,
): Omit<Product, 'sizeSource' | 'energySource' | 'massKind' | 'checkedAt' | 'dismissedFlags'> {
  return {
    ...sync(id),
    barcode: null,
    brand: null,
    kind: 'standard',
    unit: 'unit',
    unitLabel: null,
    volumeMl: null,
    massG: null,
    kcalPerUnit: null,
    kcalPer100: null,
    kcalBasis: null,
    usualLocationId: null,
    source: 'manual',
    needsDetails: 0,
    suggestionState: 'none',
    petType: null,
    essentialId: null,
    notes: null,
    ...over,
  };
}

/** Builds a live batch. */
export function makeBatch(id: string, over: Partial<Batch> & Pick<Batch, 'productId' | 'locationId' | 'quantity'>): Batch {
  return {
    ...sync(id),
    expiryDate: null,
    expiryPrecision: 'none',
    filledOn: null,
    snoozedUntil: null,
    ...over,
  };
}

const month = (productId: string, id: string, locationId: string, quantity: number, expiryDate: string, createdAt = CREATED): Batch =>
  makeBatch(id, { productId, locationId, quantity, expiryDate, expiryPrecision: 'month', createdAt, updatedAt: createdAt });

const day = (productId: string, id: string, locationId: string, quantity: number, expiryDate: string): Batch =>
  makeBatch(id, { productId, locationId, quantity, expiryDate, expiryPrecision: 'day' });

const none = (productId: string, id: string, locationId: string, quantity: number): Batch =>
  makeBatch(id, { productId, locationId, quantity });

// Checklist links use the ids of the real Portugal preset (presets/pt.ts): firstAidKit, medication
// (paracetamol) and torch. Radio, whistle and powerBank have no product (AA batteries are not a power
// bank). The preset has no line for stove gas, matches or AA batteries, so those stay unlinked.
// `sampleProductsForTestPreset` restores the ids of tests/fixtures/preset-test.ts for the unit tests
// that deliberately use that preset.
export const sampleProducts: Product[] = [
  makeProduct('p_jerrican', { name: 'Jerrican 10 L', categoryId: 'cat_water', kind: 'waterContainer', unit: 'container', volumeMl: 10000, usualLocationId: 'loc_garage' }),
  makeProduct('p_agua15', { name: 'Água mineral 1.5 L', categoryId: 'cat_water', barcode: '5601045300150', source: 'off', unit: 'bottle', volumeMl: 1500, usualLocationId: 'loc_garage' }),
  makeProduct('p_agua05', { name: 'Água 0.5 L', categoryId: 'cat_water', unit: 'bottle', volumeMl: 500 }),
  makeProduct('p_agua5', { name: 'Água 5 L (garrafão)', categoryId: 'cat_water', unit: 'bottle', volumeMl: 5000 }),
  makeProduct('p_leite', { name: 'Leite UHT meio-gordo 1 L', categoryId: 'cat_food', unit: 'carton', volumeMl: 1000, kcalPerUnit: 470 }),
  makeProduct('p_bolachas', { name: 'Bolachas Maria 200 g', categoryId: 'cat_food', unit: 'pack', massG: 200, kcalPerUnit: 880 }),
  makeProduct('p_barras', { name: 'Barras de cereais', categoryId: 'cat_food', unit: 'bar', needsDetails: 1 }),
  makeProduct('p_esparguete', { name: 'Esparguete 500 g', categoryId: 'cat_food', unit: 'pack', massG: 500, kcalPerUnit: 1750 }),
  makeProduct('p_pessego', { name: 'Pêssego em calda 820 g', categoryId: 'cat_food', unit: 'can', massG: 820, kcalPerUnit: 600 }),
  makeProduct('p_arroz', { name: 'Arroz agulha 1 kg', categoryId: 'cat_food', unit: 'pack', massG: 1000, kcalPerUnit: 3500 }),
  makeProduct('p_grao', { name: 'Grão-de-bico cozido 540 g', categoryId: 'cat_food', unit: 'jar', massG: 540, kcalPerUnit: 465 }),
  makeProduct('p_atum', { name: 'Atum em azeite 120 g', categoryId: 'cat_food', unit: 'can', massG: 120, kcalPerUnit: 230 }),
  makeProduct('p_mel', { name: 'Mel 500 g', categoryId: 'cat_food', unit: 'jar', massG: 500, needsDetails: 1 }),
  makeProduct('p_paracetamol', { name: 'Paracetamol 500 mg', categoryId: 'cat_medicine', unit: 'tablet', essentialId: 'medication' }),
  makeProduct('p_kit', { name: 'Kit de primeiros socorros', categoryId: 'cat_medicine', unit: 'kit', essentialId: 'firstAidKit' }),
  makeProduct('p_racao', { name: 'Ração para cão 3 kg', categoryId: 'cat_pets', unit: 'bag', massG: 3000, petType: 'dog' }),
  makeProduct('p_gas', { name: 'Gás para fogareiro 230 g', categoryId: 'cat_fuel_cooking', unit: 'cartridge' }),
  makeProduct('p_pilhas', { name: 'Pilhas AA', categoryId: 'cat_light_power', unit: 'battery' }),
  makeProduct('p_lanterna', { name: 'Lanterna', categoryId: 'cat_light_power', unit: 'custom', unitLabel: 'torch', essentialId: 'torch' }),
  makeProduct('p_fosforos', { name: 'Fósforos', categoryId: 'cat_fuel_cooking', unit: 'box' }),
];

const TEST_PRESET_LINKS: Record<string, string> = {
  p_paracetamol: 'painkiller',
  p_kit: 'firstAid',
  p_gas: 'stoveGas',
  p_pilhas: 'batteries',
  p_fosforos: 'matches',
};

/** The sample products linked to the lines of the test preset (preset-test.ts), not the Portugal one. */
export const sampleProductsForTestPreset: Product[] = sampleProducts.map((p) =>
  p.id in TEST_PRESET_LINKS ? { ...p, essentialId: TEST_PRESET_LINKS[p.id] as string } : p,
);

export const sampleBatches: Batch[] = [
  makeBatch('b_jerrican', { productId: 'p_jerrican', locationId: 'loc_garage', quantity: 2, filledOn: '2026-06-12' }),
  month('p_agua15', 'b_agua15_pantry', 'loc_pantry', 6, '2027-03-31', '2026-03-01T10:00:00.000Z'),
  month('p_agua15', 'b_agua15_garage', 'loc_garage', 12, '2027-11-30', '2026-09-12T10:00:00.000Z'),
  month('p_agua05', 'b_agua05', 'loc_go_bag', 1, '2027-06-30'),
  month('p_agua5', 'b_agua5', 'loc_pantry', 1, '2027-08-31'),
  day('p_leite', 'b_leite_a', 'loc_pantry', 2, '2026-11-28'),
  month('p_leite', 'b_leite_b', 'loc_pantry', 4, '2027-02-28'),
  month('p_bolachas', 'b_bolachas_a', 'loc_pantry', 1, '2026-11-30'),
  month('p_bolachas', 'b_bolachas_b', 'loc_pantry', 3, '2027-06-30'),
  day('p_barras', 'b_barras', 'loc_pantry', 6, '2026-12-15'),
  month('p_esparguete', 'b_esparguete_a', 'loc_pantry', 2, '2026-12-31'),
  month('p_esparguete', 'b_esparguete_b', 'loc_pantry', 3, '2028-08-31'),
  month('p_pessego', 'b_pessego_a', 'loc_pantry', 1, '2027-01-31'),
  month('p_pessego', 'b_pessego_b', 'loc_pantry', 2, '2028-09-30'),
  month('p_arroz', 'b_arroz', 'loc_pantry', 3, '2028-04-30'),
  month('p_grao', 'b_grao', 'loc_pantry', 6, '2029-02-28'),
  month('p_atum', 'b_atum', 'loc_pantry', 10, '2029-09-30'),
  none('p_mel', 'b_mel', 'loc_pantry', 1),
  month('p_paracetamol', 'b_paracetamol', 'loc_bathroom', 20, '2026-10-31'),
  month('p_kit', 'b_kit', 'loc_go_bag', 1, '2027-02-28'),
  day('p_racao', 'b_racao', 'loc_garage', 1, '2027-02-15'),
  none('p_gas', 'b_gas', 'loc_garage', 2),
  month('p_pilhas', 'b_pilhas', 'loc_go_bag', 8, '2031-12-31'),
  none('p_lanterna', 'b_lanterna', 'loc_go_bag', 1),
  none('p_fosforos', 'b_fosforos', 'loc_go_bag', 3),
];

export const sampleHouseholdData = {
  today: SAMPLE_TODAY,
  household: sampleHousehold,
  pets: samplePets,
  settings: sampleSettings,
  categories: sampleCategories,
  locations: sampleLocations,
  products: sampleProducts,
  batches: sampleBatches,
};
