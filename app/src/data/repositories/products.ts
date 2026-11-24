// SPDX-License-Identifier: GPL-3.0-only
// Products (docs/architecture.md 4.6). The write path keeps `needsDetails` and the one-live-product-
// per-barcode rule. Deleting a product tombstones its live batches and drops its pending lookup.
import type { Barcode, Id, Product } from '../../domain/types';
import { getDb } from '../context';
import { runWrite, write } from '../write';
import { syncedRepository } from './synced';

const repo = syncedRepository('products');

export const productsRepository = {
  ...repo,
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
