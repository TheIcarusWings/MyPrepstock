// SPDX-License-Identifier: GPL-3.0-only
// What the Open Food Facts client needs from the rest of the app. The repositories are the
// minimal slices of T4's `data/repositories` (docs/architecture.md 3.3, 4.6, 4.9, 4.10, 4.14) that
// this client uses; T4's repositories satisfy them structurally. Tests use in-memory fakes.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type {
  Barcode,
  Id,
  IsoInstant,
  Language,
  MetaValues,
  PendingLookup,
  Product,
  ScanCacheEntry,
} from '../../domain/types';
import type { Platform } from '../platform/types';
import type { OffHttp } from './types';

export interface ScanCacheRepository {
  get(barcode: Barcode): Promise<ScanCacheEntry | undefined>;
  put(entry: ScanCacheEntry): Promise<void>;
}

export interface PendingLookupsRepository {
  get(barcode: Barcode): Promise<PendingLookup | undefined>;
  list(): Promise<PendingLookup[]>;
  put(entry: PendingLookup): Promise<void>;
  remove(barcode: Barcode): Promise<void>;
  clear(): Promise<void>;
}

export interface ProductsRepository {
  get(id: Id): Promise<Product | undefined>;
  /** The live (not tombstoned) product with exactly this barcode, if any. */
  findLiveByBarcode(barcode: Barcode): Promise<Product | undefined>;
  /** Goes through the single write path (7.2). */
  put(product: Product): Promise<void>;
}

export interface MetaRepository {
  get<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | undefined>;
  put<K extends keyof MetaValues>(key: K, value: MetaValues[K]): Promise<void>;
}

/** The two settings the client reads, fresh on every call (the user can flip the switch). */
export interface OffSettingsSource {
  get(): Promise<{ lookupEnabled: boolean; language: Language }>;
}

export interface OffClock {
  now(): IsoInstant;
}

export interface OffDeps {
  platform: Platform;
  appVersion: string;
  isOnline(): boolean;
  http: OffHttp;
  scanCache: ScanCacheRepository;
  pendingLookups: PendingLookupsRepository;
  products: ProductsRepository;
  meta: MetaRepository;
  settings: OffSettingsSource;
  clock: OffClock;
  /** Resolves after `ms`. Defaults to setTimeout; tests pass a fake. */
  sleep?(ms: number): Promise<void>;
  /** Overrides the API base and staging auth (tests). */
  endpoint?: { base: string; authorization: string | null };
}
