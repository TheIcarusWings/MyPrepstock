// SPDX-License-Identifier: GPL-3.0-only
// Development and test builds only: `?seed=sample` replaces the database with the canvas sample
// household (docs/architecture.md Appendix A) so screen tasks and Playwright render real data.
// boot.ts imports this module dynamically behind the build-time test-flag constants:
// a production build contains neither this file nor the fixture (tests/e2e/startup.spec.ts and
// src/devSeed.build.test.ts check it).
import { replaceAll, type ExportData } from './data/dump';
import {
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProducts,
  sampleSettings,
} from '../tests/fixtures/sample-household';
import { sampleBagExportData } from '../tests/fixtures/sample-household-bag';
import { storeExportData } from '../tests/fixtures/store/store-household';
import type { Language } from './domain/languages';

/**
 * The fixture as export data, onboarding completed (12 Sep 2026). The canvas household is
 * Portuguese, so it uses the Portugal preset (its essentials checklist); the fixture's own targets
 * (3 L a day, 7 days) are kept, as onboarding would have copied them.
 */
export function sampleData(): ExportData {
  return structuredClone({
    household: [sampleHousehold],
    pets: samplePets,
    settings: [
      { ...sampleSettings, countryPresetId: 'pt', onboardingCompletedAt: '2026-09-12T10:00:00.000Z' },
    ],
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

/**
 * Replaces every synced store with the sample household (the device id and meta are kept); `bag`
 * loads the go-bag fixture (docs/design/go-bag.md Appendix B) instead, and `store` that fixture
 * named in `language` (the store screenshots, tests/fixtures/store/).
 */
export async function loadSampleHousehold(
  which: 'sample' | 'bag' | 'store' = 'sample',
  language: Language = 'en',
): Promise<void> {
  if (which === 'store') await replaceAll(storeExportData(language));
  else await replaceAll(which === 'bag' ? sampleBagExportData() : sampleData());
}
