// SPDX-License-Identifier: GPL-3.0-only
// Data-layer test harness: a fresh fake-indexeddb database, a fake clock and a counting id
// generator, configured as the data context and seeded (docs/architecture.md 17).
import { configureData } from '../data/context';
import type { PrepDb } from '../data/db';
import { replaceAll } from '../data/dump';
import { seedIfNew } from '../data/seed';
import type { ExportFileV1 } from '../domain/types';
import {
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../../tests/fixtures/sample-household';
import { createFakeClock, type FakeClock } from './fakeClock';
import { makeDb } from './makeDb';

export interface Harness {
  db: PrepDb;
  clock: FakeClock;
  ids: () => string;
}

/** Ids that sort in creation order, like UUIDv7. */
export function countingIds(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${String((n += 1)).padStart(6, '0')}`;
}

export async function setupData(options: { seed?: boolean; start?: string } = {}): Promise<Harness> {
  const db = makeDb();
  const clock = createFakeClock(options.start ?? '2026-11-24T09:00:00.000Z');
  const ids = countingIds();
  configureData({ db, clock, newId: ids });
  await db.open();
  if (options.seed !== false) await seedIfNew({ language: 'en', countryPresetId: 'custom' });
  return { db, clock, ids };
}

export function sampleData(): ExportFileV1['data'] {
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

/** Loads the canvas sample household (Appendix A) into the seeded database. */
export async function loadSample(): Promise<void> {
  await replaceAll(sampleData());
}
