// SPDX-License-Identifier: GPL-3.0-only
// The label check outside the add flow (docs/design/label-check.md §3.6, §3.7): saving the check
// card of the item screen, "Looks right", and "Use the Open Food Facts values". Each is one
// read-write transaction that writes the product and its barcode's correction together.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { cacheValues, productPatchFromDraft } from '../../domain/labelCheck';
import type { Id, LabelDraft, Product } from '../../domain/types';
import { getClock, getDb } from '../context';
import { DataError } from '../errors';
import { forgetCorrection, rememberCorrection } from '../repositories/labelCorrections';
import { runWrite, write } from '../write';

async function liveProduct(id: Id): Promise<Product> {
  const p = await getDb().products.get(id);
  if (!p || p.deletedAt !== null) throw new DataError('notFound', `products/${id}`);
  return p;
}

/**
 * Writes the check card's values to the product. `confirm` ("Looks right", a fix) sets
 * `checkedAt`; an edit alone keeps it as it was. The barcode's correction follows (§3.7).
 */
export function saveLabel(productId: Id, draft: LabelDraft, options: { confirm?: boolean } = {}): Promise<Product> {
  return runWrite(async () => {
    const p = await liveProduct(productId);
    const now = getClock().now();
    const confirm = options.confirm === true;
    const { checkedAt: _ignored, ...values } = productPatchFromDraft(draft, now);
    void _ignored;
    const written = await write('products', {
      ...p,
      ...values,
      checkedAt: confirm ? now : p.checkedAt,
    });
    await rememberCorrection(written, draft.packCount);
    return written;
  });
}

/**
 * §3.7 "Use the Open Food Facts values": tombstones the barcode's correction and puts the cached
 * Open Food Facts numbers back on the product (not checked). Without a cache entry the product's
 * numbers stay as they are.
 */
export function restoreOffValues(productId: Id): Promise<Product> {
  return runWrite(async () => {
    const db = getDb();
    const p = await liveProduct(productId);
    if (p.barcode === null) return p;
    await forgetCorrection(p.barcode);
    const cache = await db.scanCache.get(p.barcode);
    if (!cache || cache.status !== 'found') return p;
    const v = cacheValues(cache);
    return write('products', {
      ...p,
      ...v,
      sizeSource: v.massG !== null || v.volumeMl !== null ? 'off' : null,
      energySource: v.kcalPer100 !== null ? 'off' : null,
      massKind: null,
      dismissedFlags: [],
      checkedAt: null,
    });
  });
}

/** §3.7: the found sheet's "Use the Open Food Facts values" when no product has the barcode yet. */
export function forgetLabelCorrection(barcode: string): Promise<boolean> {
  return runWrite(() => forgetCorrection(barcode));
}
