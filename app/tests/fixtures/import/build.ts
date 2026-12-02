// SPDX-License-Identifier: GPL-3.0-only
// Import fixtures (docs/architecture.md 10.5.3, 19 T18). The "fixture device" is the canvas sample
// household (tests/fixtures/sample-household.ts, 20 products). The fixture file is a backup made on
// another phone on 18 Oct 2026 with 22 products: 17 equal to the device's, 3 new (Velas, Manta térmica,
// Sal 1 kg), and 2 that differ in quantity (Leite UHT, Pilhas AA), both edited after the device's rows.
// The device's Fósforos is not in the file. The committed files in this folder are written from these
// builders (`UPDATE_FIXTURES=1 npm test -- importFixtures`); a test keeps them identical.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { countsOf } from '../../../src/data/dump';
import type { ExportFileV1, StockEvent } from '../../../src/domain/types';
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
} from '../sample-household';

export const FIXTURE_EXPORTED_AT = '2026-10-18T09:30:00.000Z';
export const FIXTURE_NEW_NAMES = ['Velas', 'Manta térmica', 'Sal 1 kg'] as const;
export const FIXTURE_CONFLICT_IDS = ['p_leite', 'p_pilhas'] as const;
export const FIXTURE_ABSENT_ID = 'p_fosforos';

const NEWER = {
  leite: '2026-10-10T08:00:00.000Z',
  pilhas: '2026-10-12T08:00:00.000Z',
};

/** The device the fixture file is imported onto: the sample household, onboarding completed. */
export function fixtureDeviceData(): ExportFileV1['data'] {
  return structuredClone({
    household: [sampleHousehold],
    pets: samplePets,
    settings: [{ ...sampleSettings, onboardingCompletedAt: '2026-09-12T10:00:00.000Z' }],
    categories: sampleCategories,
    locations: sampleLocations,
    products: sampleProducts,
    batches: sampleBatches,
    stockEvents: [],
    kitReviews: [],
    labelCorrections: [],
    shoppingItems: [],
  });
}

const event = (id: string, productId: string, batchId: string, locationId: string, delta: number): StockEvent => ({
  id,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  deletedAt: null,
  groupId: `${id}-group`,
  productId,
  batchId,
  type: 'add',
  quantityDelta: delta,
  quantityBefore: 0,
  locationId,
  expiryDate: null,
  filledOn: null,
  previousFilledOn: null,
  previousLocationId: null,
  previousExpiryDate: null,
  previousExpiryPrecision: null,
  occurredAt: '2026-10-01T10:00:00.000Z',
});

export function fixtureBackup(): ExportFileV1 {
  const data = fixtureDeviceData();
  data.products = data.products.filter((p) => p.id !== FIXTURE_ABSENT_ID);
  data.batches = data.batches.filter((b) => b.productId !== FIXTURE_ABSENT_ID);
  // The two conflicts: one batch each with another quantity, edited later than the device's row.
  for (const b of data.batches) {
    if (b.id === 'b_leite_a') Object.assign(b, { quantity: 3, updatedAt: NEWER.leite });
    if (b.id === 'b_pilhas') Object.assign(b, { quantity: 12, updatedAt: NEWER.pilhas });
  }
  const created = '2026-10-01T10:00:00.000Z';
  data.products.push(
    makeProduct('p_velas', { name: 'Velas', categoryId: 'cat_light_power', unit: 'pack', createdAt: created, updatedAt: created }),
    makeProduct('p_manta', { name: 'Manta térmica', categoryId: 'cat_tools_other', createdAt: created, updatedAt: created }),
    makeProduct('p_sal', {
      name: 'Sal 1 kg',
      categoryId: 'cat_food',
      unit: 'pack',
      massG: 1000,
      kcalPerUnit: 0,
      createdAt: created,
      updatedAt: created,
    }),
  );
  data.batches.push(
    makeBatch('b_velas', { productId: 'p_velas', locationId: 'loc_go_bag', quantity: 2, createdAt: created, updatedAt: created }),
    makeBatch('b_manta', { productId: 'p_manta', locationId: 'loc_go_bag', quantity: 1, createdAt: created, updatedAt: created }),
    makeBatch('b_sal', { productId: 'p_sal', locationId: 'loc_pantry', quantity: 2, createdAt: created, updatedAt: created }),
  );
  data.stockEvents.push(
    event('ev_sal_add', 'p_sal', 'b_sal', 'loc_pantry', 2),
    event('ev_leite_add', 'p_leite', 'b_leite_a', 'loc_pantry', 3),
  );
  data.kitReviews.push({
    id: 'kit_2026_05',
    createdAt: '2026-05-14T10:00:00.000Z',
    updatedAt: '2026-05-14T10:30:00.000Z',
    deletedAt: null,
    startedOn: '2026-05-14',
    completedOn: '2026-05-14',
    checkIds: ['dates', 'waterRefill'],
    done: { dates: '2026-05-14T10:10:00.000Z', waterRefill: '2026-05-14T10:20:00.000Z' },
    note: null,
  });
  // Schema version 4: the shopping list (docs/design/shopping-list.md SL 9.3), one line typed by the
  // user and one ticked worked-out line.
  data.shoppingItems.push(
    {
      id: '0193a000-0000-7000-8000-00000000a001',
      createdAt: '2026-11-20T09:00:00.000Z',
      updatedAt: '2026-11-20T09:00:00.000Z',
      deletedAt: null,
      kind: 'manual',
      name: 'Sacos do lixo 50 L',
      categoryId: 'cat_tools_other',
      productId: null,
      anyProduct: 0,
      quantity: null,
      replacesBatchId: null,
      checkedAt: null,
      leftOut: 0,
    },
    {
      id: 'water_home',
      createdAt: '2026-11-21T09:00:00.000Z',
      updatedAt: '2026-11-21T09:05:00.000Z',
      deletedAt: null,
      kind: 'auto',
      name: null,
      categoryId: null,
      productId: null,
      anyProduct: 0,
      quantity: null,
      replacesBatchId: null,
      checkedAt: '2026-11-21T09:05:00.000Z',
      leftOut: 0,
    },
  );
  return {
    format: 'myprepstock-backup',
    formatVersion: 1,
    schemaVersion: 4,
    appVersion: '1.0.0',
    kind: 'export',
    exportedAt: FIXTURE_EXPORTED_AT,
    deviceId: 'fixture-other-phone',
    counts: countsOf(data),
    data,
  };
}

/** A file that parses but whose 14th batch has a date that does not exist. */
export function invalidRowBackup(): ExportFileV1 {
  const file = fixtureBackup();
  const batch = file.data.batches[13];
  if (!batch) throw new Error('fixture has fewer than 14 batches');
  batch.expiryDate = '2026-13-45';
  return file;
}

/** A file written by a newer app: refused before its rows are read. */
export function newerVersionBackup(): Record<string, unknown> {
  return { ...fixtureBackup(), schemaVersion: 99 };
}

const LABEL_FIELDS = ['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags'] as const;

/**
 * The same backup as an app before the shopping list wrote it (schema version 3: no shopping list).
 * Import lifts it with liftV3toV4 (docs/design/shopping-list.md SL 9.2).
 */
export function v3Backup(): Record<string, unknown> {
  const file = fixtureBackup();
  const { shoppingItems: _none, ...data } = file.data;
  void _none;
  const { shoppingItems: _count, ...counts } = file.counts;
  void _count;
  return { ...file, schemaVersion: 3, counts, data };
}

/**
 * The same backup as an app before the label check wrote it (schema version 2: products have no
 * number sources, events no previous date, and there is no corrections list). Import lifts it with
 * liftV2toV3 (docs/design/label-check.md §5.2).
 */
export function v2Backup(): Record<string, unknown> {
  const file = v3Backup() as unknown as ExportFileV1;
  const products = file.data.products.map((p) => {
    const row: Record<string, unknown> = { ...p };
    for (const f of LABEL_FIELDS) delete row[f];
    return row;
  });
  const stockEvents = file.data.stockEvents.map((e) => {
    const row: Record<string, unknown> = { ...e };
    delete row.previousExpiryDate;
    delete row.previousExpiryPrecision;
    return row;
  });
  const { labelCorrections: _none, ...data } = file.data;
  void _none;
  const { labelCorrections: _count, ...counts } = file.counts;
  void _count;
  return { ...file, schemaVersion: 2, counts, data: { ...data, products, stockEvents } };
}

/**
 * The same backup as an app before go-bags wrote it (schema version 1: locations have no bag
 * fields, and none of the version 3 fields). Import lifts it with liftV1toV2 and liftV2toV3
 * (docs/design/go-bag.md G 6 rule 2).
 */
export function v1Backup(): Record<string, unknown> {
  const file = v2Backup() as unknown as ExportFileV1;
  const locations = file.data.locations.map((l) => ({
    id: l.id,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
    deletedAt: l.deletedAt,
    nameKey: l.nameKey,
    name: l.name,
    sortOrder: l.sortOrder,
  }));
  return { ...file, schemaVersion: 1, data: { ...file.data, locations } };
}

export const NOT_MYPREPSTOCK = { format: 'something-else', rows: [1, 2, 3] };

export interface FixtureFile {
  name: string;
  text: string;
}

/** Every file of this folder, by name, exactly as committed. */
export function fixtureFiles(csv: string): FixtureFile[] {
  const backup = JSON.stringify(fixtureBackup(), null, 2) + '\n';
  return [
    { name: 'fixture-backup.json', text: backup },
    { name: 'fixture-inventory.csv', text: csv },
    { name: 'invalid-row.json', text: JSON.stringify(invalidRowBackup(), null, 2) + '\n' },
    { name: 'newer-version.json', text: JSON.stringify(newerVersionBackup(), null, 2) + '\n' },
    { name: 'v1-backup.json', text: JSON.stringify(v1Backup(), null, 2) + '\n' },
    { name: 'v2-backup.json', text: JSON.stringify(v2Backup(), null, 2) + '\n' },
    { name: 'v3-backup.json', text: JSON.stringify(v3Backup(), null, 2) + '\n' },
    { name: 'corrupt.json', text: backup.slice(0, Math.floor(backup.length / 2)) },
    { name: 'not-myprepstock.json', text: JSON.stringify(NOT_MYPREPSTOCK, null, 2) + '\n' },
  ];
}
