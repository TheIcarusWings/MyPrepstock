// SPDX-License-Identifier: GPL-3.0-only
// Repositories for every store (docs/architecture.md 3.3).
export { householdRepository } from './household';
export { settingsRepository } from './settings';
export { petsRepository } from './pets';
export { categoriesRepository, FALLBACK_CATEGORY_ID } from './categories';
export { locationsRepository } from './locations';
export { productsRepository } from './products';
export { batchesRepository } from './batches';
export { stockEventsRepository } from './stockEvents';
export { kitReviewsRepository } from './kitReviews';
export { labelCorrectionsRepository, rememberCorrection, forgetCorrection } from './labelCorrections';
export { scanCacheRepository, pendingLookupsRepository, remindersRepository, metaRepository } from './local';
export { isLive, syncedRepository, type NewRow, type Patch, type Row, type SyncedRepository } from './synced';
