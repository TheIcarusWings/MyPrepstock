// SPDX-License-Identifier: GPL-3.0-only
// Android and the PWA (docs/architecture.md 10.7 rule 1): no In-App Purchase at all. The Android
// build links no billing library; the plugin is listed only in `ios.includePlugins`.
import type { PurchasesService } from './types';

export const NO_PURCHASES: PurchasesService = {
  available: false,
  loadProducts: () => Promise.resolve({ ok: false, error: 'storeUnavailable' }),
  purchase: () => Promise.resolve('failed'),
};
