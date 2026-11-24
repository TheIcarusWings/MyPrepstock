// SPDX-License-Identifier: GPL-3.0-only
// Helpers shared by the client and the lookup queue: barcode variants, enqueueing a pending lookup,
// and attaching a found result to a product as a suggestion (docs/architecture.md 10.2 rules 4-5).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Barcode, Id, Product } from '../../domain/types';
import type { OffDeps } from './ports';

/** The barcode as given, plus its UPC-A <-> EAN-13 twin (10.1 rule 1). */
export function barcodeVariants(code: Barcode): Barcode[] {
  if (code.length === 12) return [code, `0${code}`];
  if (code.length === 13 && code.startsWith('0')) return [code, code.slice(1)];
  return [code];
}

export async function findLiveProduct(
  deps: Pick<OffDeps, 'products'>,
  code: Barcode,
): Promise<Product | undefined> {
  for (const variant of barcodeVariants(code)) {
    const p = await deps.products.findLiveByBarcode(variant);
    if (p && p.deletedAt === null) return p;
  }
  return undefined;
}

/** Writes or refreshes a PendingLookup due now (10.2 rule 5). Keeps the attempt history. */
export async function enqueuePending(
  deps: Pick<OffDeps, 'pendingLookups' | 'clock'>,
  barcode: Barcode,
  productId: Id | null,
): Promise<void> {
  const now = deps.clock.now();
  const existing = await deps.pendingLookups.get(barcode);
  await deps.pendingLookups.put({
    barcode,
    productId: productId ?? existing?.productId ?? null,
    createdAt: existing?.createdAt ?? now,
    attempts: existing?.attempts ?? 0,
    lastAttemptAt: existing?.lastAttemptAt ?? null,
    nextAttemptAt: now,
  });
}

/**
 * Marks the product as having a suggestion. Only `suggestionState` changes: cached data never
 * overwrites a product (10.2 rule 4), so a name the user typed stays. Returns false when there is
 * no live product to attach to (yet).
 */
export async function attachSuggestion(
  deps: Pick<OffDeps, 'products'>,
  barcode: Barcode,
  productId: Id | null,
): Promise<boolean> {
  const product = productId
    ? await deps.products.get(productId)
    : await findLiveProduct(deps, barcode);
  if (!product || product.deletedAt !== null) return false;
  if (product.barcode === null || !barcodeVariants(barcode).includes(product.barcode)) return false;
  // Already named from Open Food Facts, or the user already applied or dismissed a suggestion.
  if (product.source === 'off' || product.suggestionState !== 'none') return true;
  await deps.products.put({ ...product, suggestionState: 'available' });
  return true;
}
