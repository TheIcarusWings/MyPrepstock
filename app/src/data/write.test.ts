// SPDX-License-Identifier: GPL-3.0-only
// The single write path (docs/architecture.md 7.2): stamps, change log, monotonic updatedAt,
// tombstones, validation and live-barcode uniqueness.
import { beforeEach, describe, expect, it } from 'vitest';
import { ValidationError } from '../domain/validation';
import { type Harness, loadSample, setupData } from '../test/dataHarness';
import { productsRepository } from './repositories';
import { categoriesRepository } from './repositories/categories';
import { locationsRepository } from './repositories/locations';
import { petsRepository } from './repositories/pets';
import { settingsRepository } from './repositories/settings';
import { runWrite, write } from './write';
import { DataError } from './errors';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
});

const newProduct = (over: Record<string, unknown> = {}) => ({
  barcode: null,
  name: 'Velas',
  brand: null,
  categoryId: 'cat_tools_other',
  kind: 'standard' as const,
  unit: 'unit' as const,
  unitLabel: null,
  volumeMl: null,
  massG: null,
  kcalPerUnit: null,
  kcalPer100: null,
  kcalBasis: null,
  usualLocationId: null,
  source: 'manual' as const,
  needsDetails: 0 as const,
  suggestionState: 'none' as const,
  petType: null,
  essentialId: null,
  notes: null,
  sizeSource: null,
  energySource: null,
  massKind: null,
  checkedAt: null,
  dismissedFlags: [],
  ...over,
});

const logCount = () => h.db.changeLog.count();

describe('write path (§7.2)', () => {
  it('stamps createdAt / updatedAt and logs exactly one entry in the same transaction', async () => {
    const before = await logCount();
    const p = await productsRepository.put(newProduct());
    expect(p.createdAt).toBe('2026-11-24T09:00:00.000Z');
    expect(p.updatedAt).toBe(p.createdAt);
    expect(p.deletedAt).toBeNull();
    expect(await logCount()).toBe(before + 1);
    const last = await h.db.changeLog.orderBy(':id').last();
    expect(last).toMatchObject({ table: 'products', recordId: p.id, op: 'put', at: p.updatedAt });
    expect(last?.deviceId).toBe((await h.db.meta.get('deviceId'))?.value);
  });

  it('every synced write produces exactly one change-log row', async () => {
    const tables = ['pets', 'categories', 'locations', 'products', 'settings'] as const;
    for (const t of tables) {
      const n = await logCount();
      if (t === 'pets') await petsRepository.add('dog');
      if (t === 'categories') await categoriesRepository.create('Docs');
      if (t === 'locations') await locationsRepository.create('Attic');
      if (t === 'products') await productsRepository.put(newProduct());
      if (t === 'settings') await settingsRepository.update({ targetDays: 14 });
      expect(await logCount(), t).toBe(n + 1);
    }
  });

  it('updatedAt strictly increases even when the clock goes backwards', async () => {
    const p = await productsRepository.put(newProduct());
    let prev = p.updatedAt;
    h.clock.set('2020-01-01T00:00:00.000Z');
    for (let i = 0; i < 5; i += 1) {
      const next = await productsRepository.update(p.id, { name: `Velas ${i}` });
      expect(next.updatedAt > prev).toBe(true);
      expect(Date.parse(next.updatedAt) - Date.parse(prev)).toBe(1);
      expect(next.createdAt).toBe(p.createdAt);
      prev = next.updatedAt;
    }
    const log = await h.db.changeLog.where('[table+recordId]').equals(['products', p.id]).toArray();
    expect(log.map((e) => e.at)).toEqual([...log.map((e) => e.at)].sort());
  });

  it('a delete is a tombstone: the row stays, deletedAt = updatedAt, op delete', async () => {
    const p = await productsRepository.put(newProduct());
    h.clock.advance(1000);
    await productsRepository.remove(p.id);
    const row = await h.db.products.get(p.id);
    expect(row?.deletedAt).toBe(row?.updatedAt);
    expect(row?.deletedAt).toBe('2026-11-24T09:00:01.000Z');
    expect((await h.db.changeLog.orderBy(':id').last())?.op).toBe('delete');
    expect(await productsRepository.list()).toEqual([]);
  });

  it('refuses to run outside a read-write transaction', async () => {
    await expect(write('products', { ...newProduct(), id: 'x' })).rejects.toThrow(/runWrite/);
  });

  it('an invalid row throws ValidationError and rolls back the whole transaction (no log row)', async () => {
    const n = await logCount();
    await expect(
      runWrite(async () => {
        await write('products', { ...newProduct(), id: 'ok' });
        await write('products', { ...newProduct({ name: '' }), id: 'bad' });
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await logCount()).toBe(n);
    expect(await h.db.products.get('ok')).toBeUndefined();
  });

  it('two live products with the same barcode are impossible', async () => {
    await productsRepository.put(newProduct({ barcode: '5601045300150' }));
    await expect(productsRepository.put(newProduct({ barcode: '5601045300150' }))).rejects.toMatchObject({
      field: 'barcode',
    });
    // Two in one transaction are refused too.
    await expect(
      runWrite(async () => {
        await write('products', { ...newProduct({ barcode: '1234567890128' }), id: 'a' });
        await write('products', { ...newProduct({ barcode: '1234567890128' }), id: 'b' });
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    // Reviving a tombstoned duplicate is refused; a tombstoned one does not block a new product.
    const all = await h.db.products.where('barcode').equals('5601045300150').toArray();
    expect(all.filter((p) => p.deletedAt === null)).toHaveLength(1);
    await productsRepository.remove(all[0]!.id);
    await productsRepository.put(newProduct({ barcode: '5601045300150' }));
    const live = (await h.db.products.where('barcode').equals('5601045300150').toArray()).filter((p) => p.deletedAt === null);
    expect(live).toHaveLength(1);
    const dead = (await h.db.products.get(all[0]!.id))!;
    await expect(runWrite(() => write('products', { ...dead, deletedAt: null }))).rejects.toMatchObject({ field: 'barcode' });
  });

  it('normalises strings and maintains needsDetails', async () => {
    const p = await productsRepository.put(newProduct({ name: '  Arroz  ', brand: '  ', categoryId: 'cat_food', needsDetails: 0 }));
    expect(p.name).toBe('Arroz');
    expect(p.brand).toBeNull();
    expect(p.needsDetails).toBe(1);
    const q = await productsRepository.update(p.id, { kcalPerUnit: 3500 });
    expect(q.needsDetails).toBe(0);
  });

  it('checks references: live category, location and product', async () => {
    await expect(productsRepository.put(newProduct({ categoryId: 'nope' }))).rejects.toMatchObject({ field: 'categoryId' });
    await expect(productsRepository.put(newProduct({ usualLocationId: 'nope' }))).rejects.toMatchObject({ field: 'usualLocationId' });
  });

  it('keeps unique names of locations and categories, ignoring case', async () => {
    await locationsRepository.create('Attic');
    await expect(locationsRepository.create('attic')).rejects.toMatchObject({ field: 'name' });
    await categoriesRepository.create('Docs');
    await expect(categoriesRepository.create('DOCS')).rejects.toMatchObject({ field: 'name' });
  });
});

describe('repositories', () => {
  it('location with live batches cannot be deleted; deleting clears usual place and last used', async () => {
    await loadSample();
    await expect(locationsRepository.remove('loc_garage')).rejects.toBeInstanceOf(DataError);
    const attic = await locationsRepository.create('Attic');
    await productsRepository.update('p_mel', { usualLocationId: attic.id });
    await settingsRepository.update({ lastUsedLocationId: attic.id });
    await locationsRepository.remove(attic.id);
    expect((await productsRepository.get('p_mel'))?.usualLocationId).toBeNull();
    expect((await settingsRepository.get()).lastUsedLocationId).toBeNull();
  });

  it('built-in categories cannot be deleted; a custom one moves its products to Tools & other', async () => {
    await expect(categoriesRepository.remove('cat_food')).rejects.toMatchObject({ code: 'builtInCategory' });
    const c = await categoriesRepository.create('Docs');
    const p = await productsRepository.put(newProduct({ categoryId: c.id }));
    await categoriesRepository.remove(c.id);
    expect((await productsRepository.get(p.id))?.categoryId).toBe('cat_tools_other');
    expect((await categoriesRepository.get(c.id))?.deletedAt).not.toBeNull();
  });

  it('deleting a product tombstones its batches', async () => {
    await loadSample();
    await productsRepository.remove('p_agua15');
    const batches = await h.db.batches.where('productId').equals('p_agua15').toArray();
    expect(batches.every((b) => b.deletedAt !== null)).toBe(true);
  });

  it('pets get defaults and the next sortOrder', async () => {
    const a = await petsRepository.add('dog');
    const b = await petsRepository.add('cat');
    expect(a).toMatchObject({ waterMlPerDay: 1000, foodGPerDay: 250, sortOrder: 0 });
    expect(b).toMatchObject({ waterMlPerDay: 250, foodGPerDay: 70, sortOrder: 1 });
  });
});
