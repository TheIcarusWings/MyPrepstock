// SPDX-License-Identifier: GPL-3.0-only
// Picks the PurchasesService for the platform (docs/architecture.md 3.2, 10.7):
//   - iOS native (capabilities.tips): StoreKit through cordova-plugin-purchase, a dynamic import
//     made on first use, so neither the initial JS nor the other platforms carry it;
//   - Android and the PWA: none (no billing code at all);
//   - `?fake=purchases`, or a faked iOS platform (a browser, where StoreKit cannot run): the fake.
import type { PlatformService } from '../platform/types';
import type { FakePurchasesOptions } from './purchases.fake';
import { NO_PURCHASES } from './purchases.none';
import type { PurchasesService } from './types';

export type { PurchasesService, TipId, TipProduct } from './types';

/** Test hooks of the fake on `window` (only reachable when the `?fake=` flag is enabled). */
interface FakePurchasesWindow {
  __mpFakePurchasesOptions?: FakePurchasesOptions;
  __mpFakePurchases?: PurchasesService;
}

/** Loads the implementation on the first call and keeps it. */
function lazyService(load: () => Promise<PurchasesService>): PurchasesService {
  let service: Promise<PurchasesService> | null = null;
  const get = () => {
    service ??= load();
    service.catch(() => {
      service = null;
    });
    return service;
  };
  return {
    available: true,
    loadProducts: async () => {
      try {
        return await (await get()).loadProducts();
      } catch {
        return { ok: false, error: 'storeUnavailable' };
      }
    },
    purchase: async (id) => {
      try {
        return await (await get()).purchase(id);
      } catch {
        return 'failed';
      }
    },
  };
}

export function createPurchasesService(
  platform: Pick<PlatformService, 'platform' | 'capabilities'>,
  fake: ReadonlySet<string> = new Set(),
): PurchasesService {
  if (!platform.capabilities.tips) return NO_PURCHASES;
  if (fake.has('purchases') || (fake.has('platform') && platform.platform !== 'web')) {
    const hooks = (typeof window === 'undefined' ? {} : window) as FakePurchasesWindow;
    const service = lazyService(async () => {
      const { createFakePurchases } = await import('./purchases.fake');
      const fakeService = createFakePurchases(hooks.__mpFakePurchasesOptions);
      hooks.__mpFakePurchases = fakeService;
      return fakeService;
    });
    return service;
  }
  if (platform.platform !== 'ios') return NO_PURCHASES;
  return lazyService(async () => {
    const { createNativeIosPurchases } = await import('./purchases.ios');
    return createNativeIosPurchases();
  });
}
