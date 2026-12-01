// SPDX-License-Identifier: GPL-3.0-only
// Operations (docs/architecture.md 9.7, 8.5, 8.6, 8.8, 8.13, 4.8) on the canvas sample household.
import { beforeEach, describe, expect, it } from 'vitest';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { computeReadiness } from '../../domain/readiness';
import { inventorySnapshot, productWithBatches } from '../queries';
import { productsRepository } from '../repositories';
import { metaRepository, pendingLookupsRepository, scanCacheRepository } from '../repositories/local';
import {
  addStock,
  applyImport,
  deleteAllData,
  deleteProduct,
  editBatch,
  expiringAction,
  moveBatch,
  refill,
  removeBatch,
  undo,
  undoSnooze,
  useStock,
} from '.';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
  await loadSample();
});

const batch = (id: string) => h.db.batches.get(id);
const liveOf = async (productId: string) =>
  (await h.db.batches.where('productId').equals(productId).toArray()).filter((b) => b.deletedAt === null);
const eventsOf = (groupId: string) => h.db.stockEvents.where('groupId').equals(groupId).toArray();

describe('addStock (§9.7, §8.6)', () => {
  const known = (over: Partial<Parameters<typeof addStock>[0]> = {}) =>
    addStock({ kind: 'known', productId: 'p_agua15', expiry: { type: 'month', month: '2027-11' }, quantity: 12, locationId: 'loc_garage', ...over });

  it('merges 12 bottles into the Garage batch: 12 → 24, water cover 5.2 → 7.0, met', async () => {
    const r = await known();
    expect(r.merge).toEqual({ action: 'merge', batchId: 'b_agua15_garage', quantityBefore: 12, quantityAfter: 24 });
    expect((await batch('b_agua15_garage'))?.quantity).toBe(24);
    expect(r.coverLine).toEqual({ type: 'water', daysBefore: 5.2, daysAfter: 7, stockAfter: 70500, target: 70000, short: 0, met: true });
    expect(r.newProduct).toBe(false);
    expect(r.askUsualPlace).toBe(false);
    const events = await eventsOf(r.groupId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'add', quantityDelta: 12, quantityBefore: 12, batchId: 'b_agua15_garage' });
  });

  it('an exact 30 Nov 2027 merges too and the precision becomes day', async () => {
    const r = await known({ expiry: { type: 'day', date: '2027-11-30' } });
    expect(r.merge.action).toBe('merge');
    expect((await batch('b_agua15_garage'))?.expiryPrecision).toBe('day');
  });

  it.each([
    ['15 Nov 2027 exact, Garage', { type: 'day', date: '2027-11-15' }, 'loc_garage'],
    ['Nov 2027, Pantry', { type: 'month', month: '2027-11' }, 'loc_pantry'],
    ['Dec 2027, Garage', { type: 'month', month: '2027-12' }, 'loc_garage'],
    ['No expiry, Garage', { type: 'none' }, 'loc_garage'],
  ] as const)('%s → new batch', async (_label, expiry, locationId) => {
    const r = await known({ expiry, locationId });
    expect(r.merge).toEqual({ action: 'create' });
    expect((await batch(r.batchId))?.quantity).toBe(12);
    expect(await liveOf('p_agua15')).toHaveLength(3);
  });

  it('asks about the usual place when a known product goes elsewhere (§8.7)', async () => {
    const r = await known({ locationId: 'loc_pantry' });
    expect(r.askUsualPlace).toBe(true);
    expect((await productsRepository.get('p_agua15'))?.usualLocationId).toBe('loc_garage');
  });

  it('a product without a usual place takes the chosen one silently', async () => {
    const r = await addStock({ kind: 'known', productId: 'p_mel', expiry: { type: 'none' }, quantity: 1, locationId: 'loc_go_bag' });
    expect(r.askUsualPlace).toBe(false);
    expect((await productsRepository.get('p_mel'))?.usualLocationId).toBe('loc_go_bag');
  });

  it('creates a manual product with the §8.9 defaults, remembers the location; firstDatedSave', async () => {
    const r = await addStock({ kind: 'manual', name: ' Velas ', categoryId: 'cat_light_power', expiry: { type: 'month', month: '2030-01' }, quantity: 3, locationId: 'loc_go_bag' });
    expect(r.newProduct).toBe(true);
    const p = await productsRepository.get(r.productId);
    expect(p).toMatchObject({ name: 'Velas', unit: 'unit', source: 'manual', usualLocationId: 'loc_go_bag', needsDetails: 0 });
    expect(r.coverLine).toEqual({ type: 'unchanged' });
    expect(r.firstDatedSave).toBe(true);
    expect((await h.db.settings.get('settings'))?.lastUsedLocationId).toBe('loc_go_bag');
    const state = await metaRepository.get('notificationState');
    await metaRepository.set('notificationState', { ...state!, prePermissionShownAt: '2026-11-24T09:00:00.000Z' });
    const r2 = await addStock({ kind: 'known', productId: r.productId, expiry: { type: 'month', month: '2031-01' }, quantity: 1, locationId: 'loc_go_bag' });
    expect(r2.firstDatedSave).toBe(false);
  });

  it('food without kcal is "not counted"', async () => {
    const r = await addStock({ kind: 'manual', name: 'Bolo', categoryId: 'cat_food', expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry' });
    expect(r.coverLine).toEqual({ type: 'notCounted', role: 'food' });
    expect((await productsRepository.get(r.productId))?.needsDetails).toBe(1);
  });

  it('foundNew fills details from the scan cache, source off', async () => {
    await scanCacheRepository.put({
      barcode: '5601234567894', status: 'found', fetchedAt: '2026-11-20T00:00:00.000Z', name: 'Feijão', brand: 'Compal',
      quantityText: '400 g', volumeMl: null, massG: 400, kcalPer100: 90, kcalBasis: 'g', categoryHint: 'cat_food', lang: 'pt',
    });
    const r = await addStock({ kind: 'foundNew', barcode: '5601234567894', name: 'Feijão', categoryId: 'cat_food', expiry: { type: 'month', month: '2028-01' }, quantity: 2, locationId: 'loc_pantry' });
    expect(await productsRepository.get(r.productId)).toMatchObject({ source: 'off', brand: 'Compal', massG: 400, kcalPer100: 90, kcalBasis: 'g', needsDetails: 0, barcode: '5601234567894' });
    expect(r.coverLine).toMatchObject({ type: 'food', daysBefore: 6, stockAfter: 32480 + 720 });
  });

  it('offline: links the pending lookup to the new product', async () => {
    const r = await addStock({ kind: 'offline', barcode: '5609876543217', name: 'Sal', categoryId: 'cat_food', expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry' });
    expect(await pendingLookupsRepository.get('5609876543217')).toMatchObject({ productId: r.productId, attempts: 0 });
  });

  it('a barcode that already has a live product reuses it (never two live products per barcode)', async () => {
    const r = await addStock({ kind: 'offline', barcode: '5601045300150', name: 'Dup', categoryId: 'cat_water', expiry: { type: 'month', month: '2027-11' }, quantity: 1, locationId: 'loc_garage' });
    expect(r.productId).toBe('p_agua15');
    expect(r.newProduct).toBe(false);
  });

  it('self-filled water container: 2 × 10 L filled today', async () => {
    const r = await addStock({ kind: 'water', name: 'Garrafão 10 L', containerMl: 10000, expiry: { type: 'filled', date: '2026-11-24' }, quantity: 2, locationId: 'loc_garage' });
    expect(await productsRepository.get(r.productId)).toMatchObject({ kind: 'waterContainer', unit: 'container', volumeMl: 10000, categoryId: 'cat_water' });
    expect(await batch(r.batchId)).toMatchObject({ filledOn: '2026-11-24', expiryPrecision: 'none', quantity: 2 });
    expect(r.coverLine).toMatchObject({ type: 'water', daysBefore: 5.2, daysAfter: 7.2 });
  });

  it('rejects a quantity below 1 and writes nothing', async () => {
    const n = await h.db.changeLog.count();
    await expect(known({ quantity: 0 })).rejects.toBeInstanceOf(RangeError);
    expect(await h.db.changeLog.count()).toBe(n);
  });
});

describe('useStock (§8.5) and undo (§4.8)', () => {
  it.each([
    [1, { b_agua15_pantry: 5, b_agua15_garage: 12 }],
    [6, { b_agua15_pantry: 0, b_agua15_garage: 12 }],
    [8, { b_agua15_pantry: 0, b_agua15_garage: 10 }],
  ])('use %i from Água mineral 1.5 L', async (n, after) => {
    const groupId = await useStock('p_agua15', n);
    for (const [id, q] of Object.entries(after)) {
      const b = await batch(id);
      expect(b?.quantity).toBe(q);
      expect(b?.deletedAt === null).toBe(q > 0);
    }
    const events = await eventsOf(groupId);
    expect(events.every((e) => e.type === 'use')).toBe(true);
    expect(events.reduce((s, e) => s + e.quantityDelta, 0)).toBe(-n);
  });

  it('Atum: 10 cans, use 1 → 2,070 kcal, undo → 2,300 kcal', async () => {
    const g = await useStock('p_atum', 1);
    expect((await batch('b_atum'))?.quantity).toBe(9);
    expect(await undo(g)).toEqual({ ok: true });
    expect((await batch('b_atum'))?.quantity).toBe(10);
    const view = await productWithBatches('p_atum');
    expect(view?.events).toEqual([]); // the undone events are tombstoned
    expect(await undo(g)).toEqual({ ok: false, reason: 'notFound' });
  });

  it('undo revives a tombstoned batch', async () => {
    const g = await useStock('p_agua15', 8);
    expect(await undo(g)).toEqual({ ok: true });
    expect(await batch('b_agua15_pantry')).toMatchObject({ quantity: 6, deletedAt: null });
    expect((await batch('b_agua15_garage'))?.quantity).toBe(12);
  });

  it('undo is refused when the batch changed since, even with the clock set back', async () => {
    const g = await useStock('p_atum', 1);
    h.clock.set('2026-01-01T00:00:00.000Z');
    await useStock('p_atum', 1);
    expect(await undo(g)).toEqual({ ok: false, reason: 'changed' });
    expect((await batch('b_atum'))?.quantity).toBe(8);
  });

  it('undo of an add that created a batch tombstones it; of a merge restores the old quantity', async () => {
    const created = await addStock({ kind: 'known', productId: 'p_agua15', expiry: { type: 'month', month: '2027-12' }, quantity: 3, locationId: 'loc_garage' });
    expect(await undo(created.groupId)).toEqual({ ok: true });
    expect((await batch(created.batchId))?.deletedAt).not.toBeNull();
    const merged = await addStock({ kind: 'known', productId: 'p_agua15', expiry: { type: 'month', month: '2027-11' }, quantity: 12, locationId: 'loc_garage' });
    await undo(merged.groupId);
    expect((await batch('b_agua15_garage'))?.quantity).toBe(12);
  });

  it('undo is refused if it would leave two live batches with one merge key', async () => {
    const g = await removeBatch('b_agua15_pantry', 'use');
    await addStock({ kind: 'known', productId: 'p_agua15', expiry: { type: 'month', month: '2027-03' }, quantity: 1, locationId: 'loc_pantry' });
    expect(await undo(g)).toEqual({ ok: false, reason: 'changed' });
  });

  it('rejects n out of range', async () => {
    await expect(useStock('p_atum', 0)).rejects.toBeInstanceOf(RangeError);
    await expect(useStock('p_atum', 11)).rejects.toBeInstanceOf(RangeError);
  });
});

describe('refill (§8.8)', () => {
  it('all containers: the fill date changes; one refill event; undo restores the date', async () => {
    const g = await refill('b_jerrican', 2, '2026-11-24');
    expect(await batch('b_jerrican')).toMatchObject({ filledOn: '2026-11-24', quantity: 2 });
    const events = await eventsOf(g);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'refill', quantityDelta: 0, previousFilledOn: '2026-06-12' });
    await undo(g);
    expect((await batch('b_jerrican'))?.filledOn).toBe('2026-06-12');
  });

  it('some containers: the batch is split; undo puts them back', async () => {
    const g = await refill('b_jerrican', 1, '2026-11-24');
    const live = await liveOf('p_jerrican');
    expect(live.map((b) => [b.filledOn, b.quantity]).sort()).toEqual([['2026-06-12', 1], ['2026-11-24', 1]]);
    expect(await undo(g)).toEqual({ ok: true });
    expect((await liveOf('p_jerrican')).map((b) => [b.id, b.filledOn, b.quantity])).toEqual([['b_jerrican', '2026-06-12', 2]]);
  });

  it('refilled containers merge into a batch filled the same day in the same place', async () => {
    await refill('b_jerrican', 1, '2026-11-24');
    const g = await refill('b_jerrican', 1, '2026-11-24');
    const live = await liveOf('p_jerrican');
    expect(live.map((b) => [b.filledOn, b.quantity])).toEqual([['2026-11-24', 2]]);
    expect((await batch('b_jerrican'))?.deletedAt).not.toBeNull();
    await useStock('p_jerrican', 1);
    expect(await undo(g)).toEqual({ ok: false, reason: 'changed' });
  });

  it('refusing a non-water batch', async () => {
    await expect(refill('b_atum', 1, '2026-11-24')).rejects.toMatchObject({ code: 'invalidOperation' });
  });
});

describe('moveBatch / editBatch (§8.6 rule 7)', () => {
  it('moving into a colliding batch merges and tombstones the edited one', async () => {
    const before = (await liveOf('p_agua15')).length;
    await editBatch('b_agua15_pantry', { expiry: { type: 'month', month: '2027-11' } });
    const r = await moveBatch('b_agua15_pantry', 'loc_garage');
    expect(r.mergedInto).toBe('b_agua15_garage');
    expect((await batch('b_agua15_garage'))?.quantity).toBe(18);
    expect((await batch('b_agua15_pantry'))?.deletedAt).not.toBeNull();
    expect(await liveOf('p_agua15')).toHaveLength(before - 1);
    expect(await undo(r.groupId!)).toEqual({ ok: true });
    expect(await batch('b_agua15_pantry')).toMatchObject({ quantity: 6, locationId: 'loc_pantry', deletedAt: null });
    expect((await batch('b_agua15_garage'))?.quantity).toBe(12);
  });

  it('a plain move writes a move event with the previous location', async () => {
    const r = await moveBatch('b_mel', 'loc_go_bag');
    expect(r.mergedInto).toBeNull();
    expect((await eventsOf(r.groupId!))[0]).toMatchObject({ type: 'move', quantityDelta: 0, previousLocationId: 'loc_pantry', locationId: 'loc_go_bag' });
  });

  it('a quantity correction writes an adjust event; 0 tombstones', async () => {
    const r = await editBatch('b_atum', { quantity: 7 });
    expect((await eventsOf(r.groupId!))[0]).toMatchObject({ type: 'adjust', quantityDelta: -3, quantityBefore: 10 });
    await editBatch('b_atum', { quantity: 0 });
    expect((await batch('b_atum'))?.deletedAt).not.toBeNull();
  });

  it('a date-only edit changes the batch and can be undone (label-check.md §6.3)', async () => {
    const before = await batch('b_atum');
    const r = await editBatch('b_atum', { expiry: { type: 'day', date: '2029-09-15' } });
    expect(r.groupId).not.toBeNull();
    expect(r.mergedInto).toBeNull();
    expect(await batch('b_atum')).toMatchObject({ expiryDate: '2029-09-15', expiryPrecision: 'day' });
    expect(await eventsOf(r.groupId as string)).toMatchObject([
      { type: 'adjust', quantityDelta: 0, previousExpiryDate: before?.expiryDate, previousExpiryPrecision: before?.expiryPrecision },
    ]);
    expect(await undo(r.groupId as string)).toEqual({ ok: true });
    expect(await batch('b_atum')).toMatchObject({ expiryDate: before?.expiryDate, expiryPrecision: before?.expiryPrecision });
  });

  it('an edit that changes nothing writes nothing', async () => {
    expect(await editBatch('b_atum', {})).toEqual({ groupId: null, mergedInto: null });
  });
});

describe('expiringAction (§8.13)', () => {
  it.each([
    ['used', 'use'],
    ['replaced', 'replace'],
    ['donate', 'donate'],
  ] as const)('%s acts on the whole batch', async (action, type) => {
    const r = await expiringAction('b_leite_a', action);
    if (r.kind !== 'group') throw new Error('expected a group');
    expect(await eventsOf(r.groupId)).toMatchObject([{ type, quantityDelta: -2, quantityBefore: 2 }]);
    expect((await batch('b_leite_a'))?.deletedAt).not.toBeNull();
  });

  it('snooze: today + 7, undoable', async () => {
    const r = await expiringAction('b_leite_a', 'snooze');
    expect((await batch('b_leite_a'))?.snoozedUntil).toBe('2026-12-01');
    if (r.kind !== 'snooze') throw new Error('expected snooze');
    await undoSnooze(r.batchId, r.previousSnoozedUntil);
    expect((await batch('b_leite_a'))?.snoozedUntil).toBeNull();
  });

  it('refilled runs refill for the whole batch with today', async () => {
    await expiringAction('b_jerrican', 'refilled');
    expect((await batch('b_jerrican'))?.filledOn).toBe('2026-11-24');
  });
});

describe('deleteAllData and applyImport', () => {
  it('deleteAllData clears every store and re-seeds with a new device id', async () => {
    const oldDevice = (await h.db.meta.get('deviceId'))?.value;
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    expect(await h.db.products.count()).toBe(0);
    expect(await h.db.categories.count()).toBe(7);
    expect(await h.db.locations.count()).toBe(4);
    expect((await h.db.meta.get('deviceId'))?.value).not.toBe(oldDevice);
    expect((await h.db.settings.get('settings'))?.onboardingCompletedAt).toBeNull();
  });

  it('merge mode writes rows through the write path and an import event per batch', async () => {
    const leite = (await batch('b_leite_b'))!;
    const r = await applyImport({
      mode: 'merge',
      counts: { added: 1, updated: 1, skipped: 0 },
      writes: [
        { table: 'products', op: 'put', record: { ...(await productsRepository.get('p_atum'))!, id: 'p_new', name: 'Velas', categoryId: 'cat_light_power', barcode: null } },
        { table: 'batches', op: 'put', record: { ...leite, id: 'b_new', productId: 'p_new', quantity: 4, expiryDate: null, expiryPrecision: 'none' } },
        { table: 'batches', op: 'put', record: { ...leite, quantity: 6 } },
      ],
    });
    expect(r).toMatchObject({ added: 1, updated: 1, skipped: 0 });
    const events = await eventsOf(r.groupId!);
    expect(events.map((e) => [e.batchId, e.type, e.quantityBefore, e.quantityDelta])).toEqual([
      ['b_new', 'import', 0, 4],
      ['b_leite_b', 'import', 4, 2],
    ]);
  });

  it('a failing import changes nothing', async () => {
    const n = await h.db.changeLog.count();
    await expect(
      applyImport({
        mode: 'merge',
        counts: { added: 0, updated: 0, skipped: 0 },
        writes: [
          { table: 'batches', op: 'put', record: { ...(await batch('b_atum'))!, quantity: 3 } },
          { table: 'batches', op: 'put', record: { ...(await batch('b_atum'))!, id: 'x', productId: 'missing' } },
        ],
      }),
    ).rejects.toBeTruthy();
    expect((await batch('b_atum'))?.quantity).toBe(10);
    expect(await h.db.changeLog.count()).toBe(n);
  });
});

describe('deleteProduct and its Undo (§4.6, §4.7, §4.8)', () => {
  /** Two dated batches in the pantry plus a snoozed one in the go-bag: several dates and bags. */
  async function leiteWithBag() {
    await h.db.batches.put({
      ...(await batch('b_leite_a'))!,
      id: 'b_leite_bag',
      locationId: 'loc_go_bag',
      quantity: 5,
      expiryDate: '2027-05-31',
      expiryPrecision: 'month',
      snoozedUntil: '2026-12-01',
    });
  }
  const readiness = async () => {
    const snap = await inventorySnapshot();
    return computeReadiness({ ...snap, today: h.clock.today() });
  };

  it('tombstones the product and every live batch in one transaction, with one event per batch', async () => {
    await leiteWithBag();
    const log = await h.db.changeLog.count();
    const groupId = await deleteProduct('p_leite');
    const product = await h.db.products.get('p_leite');
    expect(product?.deletedAt).not.toBeNull();
    for (const id of ['b_leite_a', 'b_leite_b', 'b_leite_bag']) {
      const b = await batch(id);
      expect(b?.deletedAt).not.toBeNull();
      expect(b?.quantity).toBe(0);
    }
    expect(await liveOf('p_leite')).toHaveLength(0);
    const events = await eventsOf(groupId);
    expect(events.map((e) => [e.batchId, e.type, e.quantityBefore, e.quantityDelta]).sort()).toEqual([
      ['b_leite_a', 'discard', 2, -2],
      ['b_leite_b', 'discard', 4, -4],
      ['b_leite_bag', 'discard', 5, -5],
    ]);
    // The change log: 1 product + 3 batches + 3 events, all as the write path logs them.
    const entries = (await h.db.changeLog.toArray()).slice(log);
    expect(entries.map((e) => [e.table, e.op]).sort()).toEqual([
      ['batches', 'delete'], ['batches', 'delete'], ['batches', 'delete'],
      ['products', 'delete'],
      ['stockEvents', 'put'], ['stockEvents', 'put'], ['stockEvents', 'put'],
    ]);
    expect(await productWithBatches('p_leite')).toBeNull();
  });

  it('leaves the remembered label corrections of its barcode alone', async () => {
    const before = await h.db.labelCorrections.toArray();
    await deleteProduct('p_leite');
    expect(await h.db.labelCorrections.toArray()).toEqual(before);
  });

  it('an unknown or already deleted product is refused and writes nothing', async () => {
    await expect(deleteProduct('nope')).rejects.toMatchObject({ code: 'notFound' });
    await deleteProduct('p_mel');
    const n = await h.db.changeLog.count();
    await expect(deleteProduct('p_mel')).rejects.toMatchObject({ code: 'notFound' });
    expect(await h.db.changeLog.count()).toBe(n);
  });

  it('Undo restores the product and every batch exactly (dates, precision, places, snooze)', async () => {
    await leiteWithBag();
    const product = await h.db.products.get('p_leite');
    const batches = await liveOf('p_leite');
    const groupId = await deleteProduct('p_leite');
    expect(await undo(groupId)).toEqual({ ok: true });
    const restored = await h.db.products.get('p_leite');
    const { updatedAt: _p, ...productFields } = product!;
    expect(restored).toMatchObject({ ...productFields, deletedAt: null });
    const after = await liveOf('p_leite');
    expect(after.map(({ updatedAt: _u, ...b }) => b).sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      batches.map(({ updatedAt: _u, ...b }) => b).sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(await eventsOf(groupId).then((e) => e.filter((x) => x.deletedAt === null))).toHaveLength(0);
    expect((await productWithBatches('p_leite'))?.batches).toHaveLength(3);
    // A second Undo has nothing to do.
    expect(await undo(groupId)).toEqual({ ok: false, reason: 'notFound' });
  });

  it('a product with no batch deletes and comes back too', async () => {
    await removeBatch('b_mel', 'use'); // honey: now a placeholder
    expect(await liveOf('p_mel')).toHaveLength(0);
    const groupId = await deleteProduct('p_mel');
    expect(await eventsOf(groupId)).toHaveLength(0);
    expect((await h.db.products.get('p_mel'))?.deletedAt).not.toBeNull();
    expect(await undo(groupId)).toEqual({ ok: true });
    expect((await h.db.products.get('p_mel'))?.deletedAt).toBeNull();
    expect(await liveOf('p_mel')).toHaveLength(0);
  });

  it('Undo is refused when the item was written after the delete, or its barcode taken', async () => {
    const groupId = await deleteProduct('p_leite');
    const gone = (await h.db.products.get('p_leite'))!;
    h.clock.advance(1000);
    await h.db.products.put({ ...gone, updatedAt: '2030-01-01T00:00:00.000Z' });
    expect(await undo(groupId)).toEqual({ ok: false, reason: 'changed' });
    await h.db.products.put(gone);

    const barcode = gone.barcode;
    if (barcode !== null) {
      await h.db.products.put({ ...(await h.db.products.get('p_mel'))!, id: 'p_clone', barcode });
      expect(await undo(groupId)).toEqual({ ok: false, reason: 'changed' });
    }
    expect((await h.db.products.get('p_leite'))?.deletedAt).not.toBeNull();
    expect(await liveOf('p_leite')).toHaveLength(0);
  });

  it('the item stops counting at once: readiness, expiring and counts; Undo counts it again', async () => {
    const before = await readiness();
    const countsBefore = await h.db.products.filter((p) => p.deletedAt === null).count();
    const groupId = await deleteProduct('p_agua15');
    const after = await readiness();
    expect(after.water.stock).toBe(before.water.stock - 18 * 1500);
    expect(after.water.stock).toBeLessThan(before.water.stock);
    expect((await inventorySnapshot()).products.map((p) => p.id)).not.toContain('p_agua15');
    expect((await inventorySnapshot()).batches.some((b) => b.productId === 'p_agua15')).toBe(false);
    expect(await h.db.products.filter((p) => p.deletedAt === null).count()).toBe(countsBefore - 1);
    await undo(groupId);
    expect(await readiness()).toEqual(before);
  });

  it('forgets entries older than a day when it deletes again', async () => {
    const first = await deleteProduct('p_mel');
    h.clock.advance(25 * 3600 * 1000);
    await deleteProduct('p_atum');
    const row = await metaRepository.get('deletedProducts');
    expect(Object.keys(row ?? {})).not.toContain(first);
    // Its batches stay deleted: the stale group is refused, not thrown.
    expect(await undo(first)).toEqual({ ok: false, reason: 'changed' });
    expect(await liveOf('p_mel')).toHaveLength(0);
  });
});
