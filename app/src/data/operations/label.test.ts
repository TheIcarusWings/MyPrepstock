// SPDX-License-Identifier: GPL-3.0-only
// Operations of the label check and of batches with several dates (docs/design/label-check.md §3.7,
// §5, §6) on the canvas sample household: the corrections store (write, tombstone, remembered after
// the product is gone, never touched by a cache refresh), addStock with a check and with several
// dates (one transaction, one groupId, merge per line), use from a chosen batch with Undo, and a
// batch edit that joins another batch, undone exactly.
import { beforeEach, describe, expect, it } from 'vitest';
import { draftFromCache, draftFromProduct } from '../../domain/labelCheck';
import type { ScanCacheEntry } from '../../domain/types';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { labelCorrectionsRepository, productsRepository } from '../repositories';
import { scanCacheRepository } from '../repositories/local';
import { addStock, editBatch, restoreOffValues, saveLabel, undo, useStock } from '.';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
  await loadSample();
});

const live = async (productId: string) =>
  (await h.db.batches.where('productId').equals(productId).toArray()).filter((b) => b.deletedAt === null);
const eventsOf = (groupId: string) => h.db.stockEvents.where('groupId').equals(groupId).toArray();

const PACK: ScanCacheEntry = {
  barcode: '5601045399991',
  status: 'found',
  fetchedAt: '2026-11-20T10:00:00.000Z',
  name: 'Água mineral natural 6 × 1,5 L',
  brand: null,
  quantityText: '6 x 1,5 l',
  volumeMl: 9000,
  massG: null,
  kcalPer100: null,
  kcalBasis: null,
  categoryHint: 'cat_water',
  lang: 'pt',
};

describe('label corrections (§3.7, §5.2)', () => {
  it('a new product from Open Food Facts with "single ones": 1.5 L each, checked, remembered for the barcode', async () => {
    await scanCacheRepository.put(PACK);
    const label = { ...draftFromCache(PACK), volumeMl: 1500, sizeSource: 'user' as const, packCount: 6, checked: true };
    const r = await addStock({
      kind: 'foundNew',
      barcode: PACK.barcode,
      name: PACK.name as string,
      categoryId: 'cat_water',
      expiry: { type: 'month', month: '2027-11' },
      quantity: 6,
      locationId: 'loc_pantry',
      label,
    });
    const p = await productsRepository.get(r.productId);
    expect(p).toMatchObject({ volumeMl: 1500, sizeSource: 'user', source: 'off', checkedAt: h.clock.now() });
    const c = await labelCorrectionsRepository.getLive(PACK.barcode);
    expect(c).toMatchObject({ id: PACK.barcode, volumeMl: 1500, sizeSource: 'user', packCount: 6, checkedAt: h.clock.now() });
    // It is a synced row: change log entry.
    expect(await h.db.changeLog.where('[table+recordId]').equals(['labelCorrections', PACK.barcode]).count()).toBe(1);

    // The product is deleted; the correction stays and a background cache refresh never touches it.
    await productsRepository.remove(r.productId);
    await scanCacheRepository.put({ ...PACK, fetchedAt: '2026-11-25T10:00:00.000Z' });
    expect(await labelCorrectionsRepository.getLive(PACK.barcode)).toMatchObject({ volumeMl: 1500 });
  });

  it('Open Food Facts values taken unchanged and unconfirmed are not a correction', async () => {
    await scanCacheRepository.put(PACK);
    await addStock({
      kind: 'foundNew', barcode: PACK.barcode, name: 'Água', categoryId: 'cat_water',
      expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry', label: draftFromCache(PACK),
    });
    expect(await labelCorrectionsRepository.getLive(PACK.barcode)).toBeUndefined();
  });

  it('an edit on the item screen is typed on this phone; Looks right confirms; "Use the Open Food Facts values" tombstones', async () => {
    await scanCacheRepository.put({ ...PACK, barcode: '5601045300150', volumeMl: 1500 });
    const p = (await productsRepository.get('p_agua15'))!;
    const edited = await saveLabel(p.id, { ...draftFromProduct(p), volumeMl: 1000, sizeSource: 'user' });
    expect(edited).toMatchObject({ volumeMl: 1000, sizeSource: 'user', checkedAt: null });
    expect(await labelCorrectionsRepository.getLive('5601045300150')).toMatchObject({ volumeMl: 1000 });
    const confirmed = await saveLabel(p.id, draftFromProduct(edited), { confirm: true });
    expect(confirmed.checkedAt).toBe(h.clock.now());
    const restored = await restoreOffValues(p.id);
    expect(restored).toMatchObject({ volumeMl: 1500, sizeSource: 'off', checkedAt: null });
    expect(await labelCorrectionsRepository.getLive('5601045300150')).toBeUndefined();
    expect((await labelCorrectionsRepository.get('5601045300150'))?.deletedAt).not.toBeNull();
  });

  it('Edit and Add details: a changed size becomes "typed" and is remembered', async () => {
    const p = await productsRepository.update('p_agua15', { volumeMl: 1000 });
    expect(p.sizeSource).toBe('user');
    expect(await labelCorrectionsRepository.getLive('5601045300150')).toMatchObject({ volumeMl: 1000, sizeSource: 'user' });
    // A product without a barcode keeps no correction.
    await productsRepository.update('p_atum', { massG: 130 });
    expect(await labelCorrectionsRepository.list()).toHaveLength(1);
  });

  it('a known product checked in the flow is confirmed on save; unanswered, it is left alone', async () => {
    const p = (await productsRepository.get('p_atum'))!;
    await addStock({ kind: 'known', productId: p.id, expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry' });
    expect((await productsRepository.get(p.id))?.checkedAt).toBeNull();
    await addStock({ kind: 'known', productId: p.id, expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry', label: { ...draftFromProduct(p), checked: true } });
    expect((await productsRepository.get(p.id))?.checkedAt).toBe(h.clock.now());
  });
});

describe('several dates in one add (§6.1 Saving)', () => {
  it('one transaction, one groupId, one batch per date, merge decided per line', async () => {
    const r = await addStock({
      kind: 'known',
      productId: 'p_agua15',
      expiry: { type: 'none' },
      quantity: 1,
      lines: [
        { expiry: { type: 'month', month: '2028-03' }, quantity: 4 },
        { expiry: { type: 'month', month: '2027-11' }, quantity: 2 },
      ],
      locationId: 'loc_garage',
    });
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ merge: { action: 'create' }, quantity: 4, expiryDate: '2028-03-31' });
    expect(r.lines[1]).toMatchObject({ merge: { action: 'merge', batchId: 'b_agua15_garage', quantityBefore: 12, quantityAfter: 14 } });
    const events = await eventsOf(r.groupId);
    expect(events.map((e) => [e.type, e.quantityDelta])).toEqual([
      ['add', 4],
      ['add', 2],
    ]);
    expect(r.batchId).toBe(r.lines[0]?.batchId);
    // Undo takes the whole add back.
    expect(await undo(r.groupId)).toEqual({ ok: true });
    expect((await live('p_agua15')).map((b) => b.quantity).sort((a, b) => a - b)).toEqual([6, 12]);
  });

  it('a line merges into a batch an earlier line of the same add created', async () => {
    const r = await addStock({
      kind: 'known',
      productId: 'p_atum',
      expiry: { type: 'none' },
      quantity: 1,
      lines: [
        { expiry: { type: 'month', month: '2030-01' }, quantity: 3 },
        { expiry: { type: 'day', date: '2030-01-31' }, quantity: 2 },
      ],
      locationId: 'loc_pantry',
    });
    expect(r.lines[1]?.merge).toEqual({ action: 'merge', batchId: r.lines[0]?.batchId, quantityBefore: 3, quantityAfter: 5 });
    const merged = await h.db.batches.get(r.lines[0]?.batchId as string);
    expect(merged).toMatchObject({ quantity: 5, expiryPrecision: 'day' });
  });
});

describe('use from a chosen batch (§6.2)', () => {
  it('oldest first by default; a chosen batch never spills; Undo restores it', async () => {
    const fefo = await useStock('p_agua15', 1);
    expect(await eventsOf(fefo)).toMatchObject([{ batchId: 'b_agua15_pantry', quantityDelta: -1 }]);
    await undo(fefo);

    const chosen = await useStock('p_agua15', 2, { batchId: 'b_agua15_garage' });
    expect(await eventsOf(chosen)).toMatchObject([{ type: 'use', batchId: 'b_agua15_garage', quantityDelta: -2 }]);
    expect((await h.db.batches.get('b_agua15_garage'))?.quantity).toBe(10);
    expect((await h.db.batches.get('b_agua15_pantry'))?.quantity).toBe(6);
    expect(await undo(chosen)).toEqual({ ok: true });
    expect((await h.db.batches.get('b_agua15_garage'))?.quantity).toBe(12);

    await expect(useStock('p_agua15', 13, { batchId: 'b_agua15_garage' })).rejects.toThrow(RangeError);
    await expect(useStock('p_agua15', 1, { batchId: 'nope' })).rejects.toThrow();
  });
});

describe('editing a batch (§6.3, §6.5)', () => {
  it('a new date and place that join another batch: survivor + b, edited − b; Undo restores date, precision, place and both quantities', async () => {
    const before = (await h.db.batches.get('b_agua15_pantry'))!;
    // Pantry, 31 Mar 2027 (month), 6 → Garage, 30 Nov 2027 (exact day) where 12 already are.
    const r = await editBatch('b_agua15_pantry', { expiry: { type: 'day', date: '2027-11-30' }, locationId: 'loc_garage' });
    expect(r.mergedInto).toBe('b_agua15_garage');
    const events = await eventsOf(r.groupId as string);
    expect(events.map((e) => [e.type, e.batchId, e.quantityDelta])).toEqual([
      ['adjust', 'b_agua15_pantry', -6],
      ['adjust', 'b_agua15_garage', 6],
    ]);
    expect(events[0]).toMatchObject({ previousExpiryDate: '2027-03-31', previousExpiryPrecision: 'month', previousLocationId: 'loc_pantry' });
    expect(await h.db.batches.get('b_agua15_garage')).toMatchObject({ quantity: 18, expiryPrecision: 'day' });

    expect(await undo(r.groupId as string)).toEqual({ ok: true });
    expect(await h.db.batches.get('b_agua15_pantry')).toMatchObject({
      quantity: 6,
      locationId: 'loc_pantry',
      expiryDate: before.expiryDate,
      expiryPrecision: before.expiryPrecision,
      deletedAt: null,
    });
    expect(await h.db.batches.get('b_agua15_garage')).toMatchObject({ quantity: 12, expiryPrecision: 'month' });
  });

  it('Undo is refused once a batch changed after the edit', async () => {
    const r = await editBatch('b_agua15_pantry', { expiry: { type: 'month', month: '2027-11' }, locationId: 'loc_garage' });
    h.clock.advance(1000);
    await useStock('p_agua15', 1, { batchId: 'b_agua15_garage' });
    expect(await undo(r.groupId as string)).toEqual({ ok: false, reason: 'changed' });
    expect((await live('p_agua15')).map((b) => b.quantity)).toEqual([17]);
  });

  it('a quantity edit and a move are undoable too', async () => {
    const q = await editBatch('b_atum', { quantity: 7 });
    expect(await undo(q.groupId as string)).toEqual({ ok: true });
    expect((await h.db.batches.get('b_atum'))?.quantity).toBe(10);
    const m = await editBatch('b_atum', { locationId: 'loc_garage' });
    expect(await undo(m.groupId as string)).toEqual({ ok: true });
    expect((await h.db.batches.get('b_atum'))?.locationId).toBe('loc_pantry');
  });
});
