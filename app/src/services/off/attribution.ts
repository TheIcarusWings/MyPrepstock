// SPDX-License-Identifier: GPL-3.0-only
// Open Food Facts attribution (docs/architecture.md 10.2 rule 7). Shown by Settings -> About.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { OffAttribution } from './types';

export const OFF_ATTRIBUTION: OffAttribution = Object.freeze({
  name: 'Open Food Facts',
  url: 'https://world.openfoodfacts.org',
  databaseLicence: Object.freeze({
    name: 'Open Database License (ODbL) 1.0',
    url: 'https://opendatacommons.org/licenses/odbl/1-0/',
  }),
  contentsLicence: Object.freeze({
    name: 'Database Contents License 1.0',
    url: 'https://opendatacommons.org/licenses/dbcl/1-0/',
  }),
  termsUrl: 'https://world.openfoodfacts.org/terms-of-use',
} as const);
