// SPDX-License-Identifier: GPL-3.0-only
// One product (docs/architecture.md 11.2, 8.5):
//   useProduct(id)             productWithBatches(id): product, live batches, History (newest
//                              first); `null` when it does not exist or was deleted
//   useOrder(id)               its live batches oldest first (domain useOrder, §8.5): "Use first"
//   useProductByBarcode(code)  findProductByBarcode(code): live product or null
import { useMemo } from 'react';
import {
  findProductByBarcode,
  productWithBatches,
  type ProductWithBatches,
} from '../../data/queries';
// Renamed on import: the domain function is not a React hook.
import { useOrder as oldestFirst } from '../../domain/stock';
import type { Barcode, Batch, Id, Product } from '../../domain/types';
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
