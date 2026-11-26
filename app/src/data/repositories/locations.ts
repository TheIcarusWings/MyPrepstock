// SPDX-License-Identifier: GPL-3.0-only
// Locations (docs/architecture.md 4.5). A location with live batches cannot be deleted (E7: the UI
// moves them first with operations/moveBatch). Deleting clears `usualLocationId` on products that
// pointed to it, and `settings.lastUsedLocationId`, in the same transaction.
import { LOCATION_BAG_DEFAULTS, SETTINGS_ID, type Id, type Location } from '../../domain/types';
import { getDb } from '../context';
import { DataError } from '../errors';
import { runWrite, write } from '../write';
import { syncedRepository } from './synced';

const repo = syncedRepository('locations');

export const locationsRepository = {
  get: repo.get,
  getLive: repo.getLive,
  list: repo.list,
  listAll: repo.listAll,
  async listSorted(): Promise<Location[]> {
    return (await repo.list()).sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1));
  },
  create(name: string): Promise<Location> {
    return runWrite(async () => {
      const all = await repo.listAll();
      const sortOrder = all.reduce((m, l) => Math.max(m, l.sortOrder + 1), 0);
      return repo.put({ nameKey: null, name, sortOrder, ...LOCATION_BAG_DEFAULTS });
    });
  },
  rename(id: Id, name: string): Promise<Location> {
    return repo.update(id, { name, nameKey: null });
  },
  update: repo.update,
  /** Number of live batches stored there (for the "Move its N batches to…" sheet). */
  async liveBatchCount(id: Id): Promise<number> {
    return getDb().batches.where('locationId').equals(id).filter((b) => b.deletedAt === null).count();
  },
  remove(id: Id): Promise<void> {
    return runWrite(async () => {
      const db = getDb();
      const loc = await repo.getLive(id);
      if (!loc) return;
      if ((await locationsRepository.liveBatchCount(id)) > 0) throw new DataError('locationInUse');
      const products = await db.products.filter((p) => p.deletedAt === null && p.usualLocationId === id).toArray();
      for (const p of products) await write('products', { ...p, usualLocationId: null });
      const settings = await db.settings.get(SETTINGS_ID);
      if (settings && settings.lastUsedLocationId === id) {
        await write('settings', { ...settings, lastUsedLocationId: null });
      }
      await write('locations', loc, 'delete');
    });
  },
};
