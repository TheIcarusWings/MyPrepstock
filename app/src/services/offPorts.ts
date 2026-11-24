// SPDX-License-Identifier: GPL-3.0-only
// Adapters from the T4 repositories to the slices the Open Food Facts client needs
// (services/off/ports.ts, docs/architecture.md 10.2). The shapes differ only in names and return
// values: `findByBarcode` → `findLiveByBarcode`, `set` → `put`, writes resolve to void.
import type { Clock } from '../data/clock';
import {
  metaRepository,
  pendingLookupsRepository,
  productsRepository,
  scanCacheRepository,
  settingsRepository,
} from '../data/repositories';
import type {
  MetaRepository,
  OffSettingsSource,
  PendingLookupsRepository,
  ProductsRepository,
  ScanCacheRepository,
} from './off/ports';

export interface OffDataPorts {
  scanCache: ScanCacheRepository;
  pendingLookups: PendingLookupsRepository;
  products: ProductsRepository;
  meta: MetaRepository;
  settings: OffSettingsSource;
  clock: { now(): string };
}

export function createOffDataPorts(clock: Clock): OffDataPorts {
  return {
    scanCache: {
      get: (barcode) => scanCacheRepository.get(barcode),
      put: (entry) => scanCacheRepository.put(entry),
    },
    pendingLookups: {
      get: (barcode) => pendingLookupsRepository.get(barcode),
      list: () => pendingLookupsRepository.list(),
      put: (entry) => pendingLookupsRepository.put(entry),
      remove: async (barcode) => {
        await pendingLookupsRepository.remove(barcode);
      },
      clear: async () => {
        await pendingLookupsRepository.clear();
      },
    },
    products: {
      get: (id) => productsRepository.get(id),
      findLiveByBarcode: (barcode) => productsRepository.findByBarcode(barcode),
      put: async (product) => {
        await productsRepository.put(product);
      },
    },
    meta: {
      get: (key) => metaRepository.get(key),
      put: (key, value) => metaRepository.set(key, value),
    },
    settings: {
      get: async () => {
        const s = await settingsRepository.get();
        return { lookupEnabled: s.lookupEnabled, language: s.language };
      },
    },
    clock: { now: () => clock.now() },
  };
}
