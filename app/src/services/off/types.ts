// SPDX-License-Identifier: GPL-3.0-only
// Open Food Facts client contract: docs/architecture.md 10.2 (and 9.1 for resolveBarcode).
// ui/ may import this file; it holds types only.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Barcode, Id, IsoInstant, Product, ScanCacheEntry } from '../../domain/types';

export type LookupResult =
  | { status: 'found'; entry: ScanCacheEntry; fromCache: boolean }
  | { status: 'notFound'; fromCache: boolean }
  /** The lookup switch is off. */
  | { status: 'disabled' }
  /** No network (or `cacheOnly` and nothing cached). */
  | { status: 'offline' }
  | { status: 'rateLimited'; retryAt: IsoInstant }
  | { status: 'error'; kind: 'timeout' | 'http' | 'parse' };

export type ResolveResult =
  | { kind: 'known'; product: Product }
  | { kind: 'foundNew'; cache: ScanCacheEntry }
  | { kind: 'online' | 'offline' }
  | { kind: 'invalid' };

export interface OffClient {
  /** Cache first, then network if allowed. Never throws. */
  lookup(
    barcode: Barcode,
    opts?: { signal?: AbortSignal; cacheOnly?: boolean },
  ): Promise<LookupResult>;
  /** 9.1: decides the add-flow variant. Never throws. */
  resolveBarcode(barcode: Barcode): Promise<ResolveResult>;
  readonly attribution: OffAttribution;
}

/** One HTTP GET. `http.native.ts` (CapacitorHttp) and `http.web.ts` (fetch). Never throws. */
export interface OffHttp {
  get(
    url: string,
    headers: Record<string, string>,
    timeoutMs: number,
  ): Promise<{ status: number; body: unknown } | { networkError: true; timedOut?: boolean }>;
}

export interface LookupQueue {
  /**
   * Queues a barcode for a later lookup. The add flow calls it again with the saved product's id
   * after saving a product named by hand in the `offline` variant, so the suggestion finds it.
   */
  enqueue(barcode: Barcode, productId: Id | null): Promise<void>;
  /** Tries due entries. Called on start-up, resume and reconnect. Returns how many were resolved. */
  drain(): Promise<number>;
  /** Called when the lookup switch is turned off. */
  clear(): Promise<void>;
}

export interface OffAttribution {
  name: 'Open Food Facts';
  url: 'https://world.openfoodfacts.org';
  databaseLicence: {
    name: 'Open Database License (ODbL) 1.0';
    url: 'https://opendatacommons.org/licenses/odbl/1-0/';
  };
  contentsLicence: {
    name: 'Database Contents License 1.0';
    url: 'https://opendatacommons.org/licenses/dbcl/1-0/';
  };
  termsUrl: 'https://world.openfoodfacts.org/terms-of-use';
}
