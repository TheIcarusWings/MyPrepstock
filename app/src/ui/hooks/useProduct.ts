// SPDX-License-Identifier: GPL-3.0-only
// One product (docs/architecture.md 11.2, 8.5):
//   useProduct(id)             productWithBatches(id): product, live batches, History (newest
//                              first); `null` when it does not exist or was deleted
//   useOrder(id)               its live batches oldest first (domain useOrder, §8.5): "Use first"
//   useProductByBarcode(code)  findProductByBarcode(code): live product or null
//   useLabelSources(code)      the barcode's live label correction and scan-cache entry
//                              (docs/design/label-check.md §3.6, §3.7)
import { useMemo } from 'react';
import {
  findProductByBarcode,
  labelCorrectionOf,
  productWithBatches,
  scanCacheOf,
  type ProductWithBatches,
} from '../../data/queries';
// Renamed on import: the domain function is not a React hook.
import { useOrder as oldestFirst } from '../../domain/stock';
import type { Barcode, Batch, Id, LabelCorrection, Product, ScanCacheEntry } from '../../domain/types';
import { useSettings } from './useInventory';
import { useLive } from './useLive';

export type { ProductWithBatches } from '../../data/queries';

export function useProduct(id: Id): ProductWithBatches | null | undefined {
  return useLive(() => productWithBatches(id), [id]);
}

export function useOrder(id: Id): Batch[] | null | undefined {
  const product = useProduct(id);
  const settings = useSettings();
  return useMemo(() => {
    if (product === null) return null;
    if (!product || !settings) return undefined;
    return oldestFirst(product.batches, product.product, settings);
  }, [product, settings]);
}

export function useProductByBarcode(barcode: Barcode | null): Product | null | undefined {
  return useLive(() => (barcode === null ? null : findProductByBarcode(barcode)), [barcode]);
}

export interface LabelSources {
  correction: LabelCorrection | null;
  cache: ScanCacheEntry | null;
}

export function useLabelSources(barcode: Barcode | null): LabelSources | undefined {
  return useLive(
    async () =>
      barcode === null
        ? { correction: null, cache: null }
        : { correction: await labelCorrectionOf(barcode), cache: await scanCacheOf(barcode) },
    [barcode],
  );
}
