// SPDX-License-Identifier: GPL-3.0-only
// Shared shape of the repositories of synced stores (docs/architecture.md 3.3): get, list, put,
// update, remove, each write going through data/write.ts in its own transaction (or the caller's).
import type { Id, SyncedTable } from '../../domain/types';
import { getDb, nextId } from '../context';
import { DataError } from '../errors';
import type { StoreRows } from '../schema';
import { runWrite, write, type Writable } from '../write';

export type Row<T extends SyncedTable> = StoreRows[T];
/** A new row: id optional (a UUIDv7 is generated), stamps computed by the write path. */
export type NewRow<T extends SyncedTable> = Omit<Writable<T>, 'id'> & { id?: Id };
export type Patch<T extends SyncedTable> = Partial<Omit<Row<T>, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>;

export const isLive = <R extends { deletedAt: string | null }>(r: R | undefined): r is R =>
  r !== undefined && r.deletedAt === null;

export interface SyncedRepository<T extends SyncedTable> {
  /** The row, tombstoned or not; undefined if it never existed. */
  get(id: Id): Promise<Row<T> | undefined>;
  /** The row if it is live. */
  getLive(id: Id): Promise<Row<T> | undefined>;
  /** Live rows. */
  list(): Promise<Row<T>[]>;
  /** Every row, tombstones included. */
  listAll(): Promise<Row<T>[]>;
  /** Creates a row (generating its id) or replaces one, through the write path. */
  put(row: NewRow<T>): Promise<Row<T>>;
  /** Merges `patch` into the live row. */
  update(id: Id, patch: Patch<T>): Promise<Row<T>>;
  /** Tombstones the row. No-op if it is already gone. */
  remove(id: Id): Promise<void>;
}

export function syncedRepository<T extends SyncedTable>(table: T): SyncedRepository<T> {
  const t = () => getDb().table<Row<T>, Id>(table);
  const repo: SyncedRepository<T> = {
    get: (id) => t().get(id),
    getLive: async (id) => {
      const r = await t().get(id);
      return isLive(r) ? r : undefined;
    },
    list: async () => (await t().toArray()).filter((r) => r.deletedAt === null),
    listAll: () => t().toArray(),
    put: (row) =>
      runWrite(() => write(table, { ...row, id: row.id ?? nextId() } as Writable<T>, 'put')),
    update: (id, patch) =>
      runWrite(async () => {
        const current = await repo.getLive(id);
        if (!current) throw new DataError('notFound', `${table}/${id}`);
        return write(table, { ...current, ...patch } as Writable<T>, 'put');
      }),
    remove: (id) =>
      runWrite(async () => {
        const current = await repo.getLive(id);
        if (current) await write(table, current as Writable<T>, 'delete');
      }),
  };
  return repo;
}
