// SPDX-License-Identifier: GPL-3.0-only
// Categories (docs/architecture.md 4.4). Built-ins can be renamed (name set, nameKey cleared) but
// never deleted. Deleting a custom category moves its products to `cat_tools_other` in the same
// transaction.
import type { Category, Id } from '../../domain/types';
import { getDb } from '../context';
import { DataError } from '../errors';
import { runWrite, write } from '../write';
import { syncedRepository } from './synced';

const repo = syncedRepository('categories');
export const FALLBACK_CATEGORY_ID = 'cat_tools_other';

export const categoriesRepository = {
  get: repo.get,
  getLive: repo.getLive,
  list: repo.list,
  listAll: repo.listAll,
  /** Creates a custom category. */
  create(name: string): Promise<Category> {
    return runWrite(async () => {
      const all = await repo.listAll();
      const sortOrder = all.reduce((m, c) => Math.max(m, c.sortOrder + 1), 0);
      return repo.put({ builtIn: false, nameKey: null, name, role: 'other', illustrationId: 'toolbox', sortOrder });
    });
  },
  rename(id: Id, name: string): Promise<Category> {
    return repo.update(id, { name, nameKey: null });
  },
  update: repo.update,
  remove(id: Id): Promise<void> {
    return runWrite(async () => {
      const cat = await repo.getLive(id);
      if (!cat) return;
      if (cat.builtIn) throw new DataError('builtInCategory');
      const products = await getDb().products.where('categoryId').equals(id).toArray();
      for (const p of products) {
        if (p.deletedAt === null) await write('products', { ...p, categoryId: FALLBACK_CATEGORY_ID });
      }
      await write('categories', cat, 'delete');
    });
  },
};
