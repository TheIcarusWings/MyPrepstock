// SPDX-License-Identifier: GPL-3.0-only
// Label corrections (docs/design/label-check.md §5.2): one synced row per barcode, its id is the
// barcode. Written through the single write path in the same transaction as the product they come
// from; read when a barcode is scanned and no live product has it (§3.7). Never sent anywhere.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { correctionFromProduct } from '../../domain/labelCheck';
import type { Barcode, LabelCorrection, Product } from '../../domain/types';
import { getDb } from '../context';
import { write } from '../write';
import { syncedRepository } from './synced';

const repo = syncedRepository('labelCorrections');

const sameRow = (a: Omit<LabelCorrection, 'createdAt' | 'updatedAt' | 'deletedAt'>, b: LabelCorrection) =>
  b.deletedAt === null &&
  (['volumeMl', 'massG', 'massKind', 'kcalPer100', 'kcalBasis', 'kcalPerUnit', 'sizeSource', 'energySource', 'packCount', 'checkedAt'] as const).every(
    (k) => a[k] === b[k],
  ) &&
  a.dismissedFlags.join() === b.dismissedFlags.join();

/**
 * §3.7: remembers the product's numbers for its barcode when the user typed, read or confirmed
 * them. Runs inside the caller's write transaction. `packCount` is kept from an earlier row when
 * not given. An unchanged row is not written again.
 */
export async function rememberCorrection(product: Product, packCount: number | null = null): Promise<void> {
  const previous = product.barcode === null ? undefined : await getDb().labelCorrections.get(product.barcode);
  const row = correctionFromProduct(product, packCount ?? (previous?.deletedAt === null ? previous.packCount : null));
  if (!row) return;
  if (previous && sameRow(row, previous)) return;
  await write('labelCorrections', row);
}

/** Tombstones the barcode's correction ("Use the Open Food Facts values"). Inside a write transaction. */
export async function forgetCorrection(barcode: Barcode): Promise<boolean> {
  const previous = await getDb().labelCorrections.get(barcode);
  if (!previous || previous.deletedAt !== null) return false;
  await write('labelCorrections', previous, 'delete');
  return true;
}

export const labelCorrectionsRepository = {
  get: repo.get,
  list: repo.list,
  listAll: repo.listAll,
  /** The live correction for a barcode, if any. */
  async getLive(barcode: Barcode): Promise<LabelCorrection | undefined> {
    const row = await getDb().labelCorrections.get(barcode);
    return row && row.deletedAt === null ? row : undefined;
  },
};
