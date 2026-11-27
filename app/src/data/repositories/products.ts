// SPDX-License-Identifier: GPL-3.0-only
// Products (docs/architecture.md 4.6). The write path keeps `needsDetails` and the one-live-product-
// per-barcode rule. Deleting a product tombstones its live batches and drops its pending lookup.
// An edit of the size or energy (Edit, Add details) makes that number "typed on this phone" and is
// remembered for the barcode (docs/design/label-check.md §3.4 Behaviour, §3.7).
import { editNumbers } from '../../domain/labelCheck';
import type { Barcode, Id, Product } from '../../domain/types';
import { getDb } from '../context';
import { DataError } from '../errors';
import { runWrite, write } from '../write';
import { rememberCorrection } from './labelCorrections';
import { syncedRepository, type Patch } from './synced';

const repo = syncedRepository('products');

export const productsRepository = {
  ...repo,
  /** Merges `patch` into the live product; a changed size or energy gets the `user` source. */
  update(id: Id, patch: Patch<'products'>): Promise<Product> {
    return runWrite(async () => {
      const current = await repo.getLive(id);
      if (!current) throw new DataError('notFound', `products/${id}`);
      const { next, numbersChanged } = editNumbers(current, patch);
      const written = await write('products', next, 'put');
      if (numbersChanged) await rememberCorrection(written);
      return written;
    });
  },
  /** The live product with this barcode, if any. */
  async findByBarcode(barcode: Barcode): Promise<Product | undefined> {
    const rows = await getDb().products.where('barcode').equals(barcode).toArray();
    return rows.find((p) => p.deletedAt === null);
  },
  remove(id: Id): Promise<void> {
    return runWrite(async () => {
      const db = getDb();
      const product = await repo.getLive(id);
      if (!product) return;
      const batches = await db.batches.where('productId').equals(id).toArray();
      for (const b of batches) if (b.deletedAt === null) await write('batches', b, 'delete');
      const pending = await db.pendingLookups.filter((l) => l.productId === id).primaryKeys();
      await db.pendingLookups.bulkDelete(pending);
      await write('products', product, 'delete');
    });
  },
};
