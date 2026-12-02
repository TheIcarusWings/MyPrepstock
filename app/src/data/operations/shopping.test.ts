// SPDX-License-Identifier: GPL-3.0-only
// Shopping list operations (docs/design/shopping-list.md SL 9.1, SL 16 items 19 to 22) on Appendix A:
// one write and one change-log entry per tick, an `auto` row that carries nothing is tombstoned and a
// later tick revives the same id, the clean-up, "Delete item", and saving a line in the add's
// transaction with the expired batch taken out of stock (and Undo).
import { beforeEach, describe, expect, it } from 'vitest';
import type { ShoppingItem } from '../../domain/types';
import { ValidationError, validateShoppingItem } from '../../domain/validation';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import {
  addManual,
  addProduct,
  addStockForLine,
  cleanUpShopping,
  deleteProduct,
  editLine,
  removeLine,
  requestBagSupplies,
  restoreLine,
  setChecked,
  setLeftOut,
  setPack,
  setShoppingMeta,
  shoppingMeta,
  undo,
} from '.';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
  await loadSample();
});

const row = (id: string) => h.db.shoppingItems.get(id);
const logFor = async (id: string) => (await h.db.changeLog.toArray()).filter((e) => e.table === 'shoppingItems' && e.recordId === id);

const base: ShoppingItem = {
  id: 'x',
  createdAt: '2026-11-24T09:00:00.000Z',
  updatedAt: '2026-11-24T09:00:00.000Z',
  deletedAt: null,
  kind: 'manual',
  name: 'Velas',
  categoryId: null,
  productId: null,
  anyProduct: 0,
  quantity: null,
  replacesBatchId: null,
  checkedAt: null,
  leftOut: 0,
};

describe('validation (SL 9.1)', () => {
  it('19. each invariant rejects a bad row', () => {
    expect(() => validateShoppingItem(base)).not.toThrow();
    const bad: Array<Partial<ShoppingItem>> = [
      { id: 'a b' },
      { kind: 'other' as never },
      { name: '' },
      { name: 'x'.repeat(121) },
      { name: ' padded ' },
      { kind: 'product', name: 'x', productId: 'p' },
      { kind: 'product', name: null, productId: null },
      { kind: 'auto', id: 'rep_p', name: null, productId: 'p_agua15' },
      { kind: 'auto', id: 'rep_p', name: null, anyProduct: 1 },
      { quantity: 0 },
      { quantity: 10_000 },
      { quantity: 1.5 },
      { kind: 'auto', id: 'water_home', name: null, quantity: 3 },
      { replacesBatchId: 'b' },
      { checkedAt: 'yesterday' },
      { leftOut: 1 },
      { categoryId: 'cat_food', kind: 'auto', id: 'water_home', name: null },
    ];
    for (const over of bad) expect(() => validateShoppingItem({ ...base, ...over }), JSON.stringify(over)).toThrow(ValidationError);
    expect(() => validateShoppingItem({ ...base, kind: 'auto', id: 'water_home', name: null, productId: 'p_agua15' })).not.toThrow();
    expect(() => validateShoppingItem({ ...base, kind: 'auto', id: 'food_home', name: null, anyProduct: 1, leftOut: 1 })).not.toThrow();
  });

  it('the write path checks the aisle and the product exist', async () => {
    await expect(addManual({ name: 'Velas', categoryId: 'cat_nope' })).rejects.toThrow(/categoryId/);
    await expect(addProduct({ productId: 'p_nope' })).rejects.toThrow(/products/);
  });
});

describe('ticks, left out and pack choices (SL 9.1)', () => {
  it('20. one write and one change-log entry each; a row that carries nothing is tombstoned; re-ticking revives the id', async () => {
    await setChecked('water_home', true);
    expect(await row('water_home')).toMatchObject({ kind: 'auto', checkedAt: h.clock.now(), deletedAt: null });
    expect(await logFor('water_home')).toHaveLength(1);
    h.clock.advance(1000);
    await setChecked('water_home', false);
    const gone = await row('water_home');
    expect(gone?.deletedAt).not.toBeNull();
    expect(await logFor('water_home')).toHaveLength(2);
    h.clock.advance(1000);
    await setChecked('water_home', true);
    expect(await row('water_home')).toMatchObject({ deletedAt: null, createdAt: gone?.createdAt });
    expect(await logFor('water_home')).toHaveLength(3);

    await setPack('food_home', 'p_esparguete');
    expect(await row('food_home')).toMatchObject({ productId: 'p_esparguete', anyProduct: 0 });
    await setPack('food_home', 'any');
    expect(await row('food_home')).toMatchObject({ productId: null, anyProduct: 1 });
    await setPack('food_home', null);
    expect((await row('food_home'))?.deletedAt).not.toBeNull();

    await setChecked('rep_p_leite', true);
    await setLeftOut('rep_p_leite', true);
    // Left out clears the tick: a left-out line is not in the basket.
    expect(await row('rep_p_leite')).toMatchObject({ leftOut: 1, checkedAt: null });
    await setLeftOut('rep_p_leite', false);
    expect((await row('rep_p_leite'))?.deletedAt).not.toBeNull();
  });

  it('own lines: add, edit, tick, remove and restore; a folded product row follows its rep_ line', async () => {
    const own = await addManual({ name: '  Velas  ', quantity: 4, categoryId: 'cat_light_power' });
    expect(own).toMatchObject({ kind: 'manual', name: 'Velas', quantity: 4, categoryId: 'cat_light_power' });
    await editLine(own.id, { name: 'Velas grandes', quantity: null });
    expect(await row(own.id)).toMatchObject({ name: 'Velas grandes', quantity: null });
    await setChecked(own.id, true);
    expect((await row(own.id))?.checkedAt).toBe(h.clock.now());
    const removed = await removeLine(own.id);
    expect((await row(own.id))?.deletedAt).not.toBeNull();
    await restoreLine(removed as ShoppingItem);
    expect((await row(own.id))?.deletedAt).toBeNull();

    const folded = await addProduct({ productId: 'p_leite', quantity: 6 });
    // A second "Add to shopping list" updates the same line.
    expect((await addProduct({ productId: 'p_leite', quantity: 3 })).id).toBe(folded.id);
    await setChecked('rep_p_leite', true, [folded.id]);
    expect((await row(folded.id))?.checkedAt).not.toBeNull();
  });

  it('a bag request writes the two rows once; they stay without a tick', async () => {
    await requestBagSupplies('loc_go_bag');
    await requestBagSupplies('loc_go_bag');
    expect(await row('water_loc_go_bag')).toMatchObject({ kind: 'auto', deletedAt: null });
    expect(await logFor('water_loc_go_bag')).toHaveLength(1);
    await setChecked('water_loc_go_bag', true);
    await setChecked('water_loc_go_bag', false);
    expect((await row('water_loc_go_bag'))?.deletedAt).toBeNull();
  });

  it('meta: plan or shop mode on this device only, never in the synced stores', async () => {
    expect(await shoppingMeta()).toMatchObject({ mode: 'plan', scope: 'all' });
    await setShoppingMeta({ mode: 'shop', startedAt: h.clock.now() });
    expect(await shoppingMeta()).toMatchObject({ mode: 'shop' });
    expect((await h.db.changeLog.toArray()).some((e) => e.recordId === 'shopping')).toBe(false);
  });
});

describe('clean-up (SL 9.1)', () => {
  it('21. a stale auto row older than 24 hours is tombstoned, a fresh one is not; deleting an item tombstones its rows', async () => {
    await setChecked('rep_gone', true);
    await setChecked('water_home', true);
    h.clock.advance(23 * 3600 * 1000);
    expect(await cleanUpShopping(new Set(['water_home']))).toBe(0);
    h.clock.advance(2 * 3600 * 1000);
    expect(await cleanUpShopping(new Set(['water_home']))).toBe(1);
    expect((await row('rep_gone'))?.deletedAt).not.toBeNull();
    expect((await row('water_home'))?.deletedAt).toBeNull();

    const own = await addProduct({ productId: 'p_pilhas', quantity: 4 });
    await setPack('water_home', 'p_agua5');
    await deleteProduct('p_pilhas');
    await deleteProduct('p_agua5');
    expect((await row(own.id))?.deletedAt).not.toBeNull();
    // The pack choice is forgotten, the tick stays.
    expect(await row('water_home')).toMatchObject({ productId: null, deletedAt: null });
  });
});

describe('saving a line (SL 8)', () => {
  const addParacetamol = () =>
    addStockForLine(
      { kind: 'known', productId: 'p_paracetamol', expiry: { type: 'month', month: '2028-11' }, quantity: 20, locationId: 'loc_bathroom' },
      'rep_p_paracetamol',
    );

  it('22. the line is cleared and the expired batch replaced in the add transaction; Undo restores it and keeps the new stock', async () => {
    await setChecked('rep_p_paracetamol', true);
    const result = await addParacetamol();
    expect((await row('rep_p_paracetamol'))?.deletedAt).not.toBeNull();
    expect(result.shopping.removed).toEqual([{ quantity: 20, expiryDate: '2026-10-31' }]);
    const old = await h.db.batches.get('b_paracetamol');
    expect(old?.deletedAt).not.toBeNull();
    const events = await h.db.stockEvents.where('groupId').equals(result.shopping.removedGroupId as string).toArray();
    expect(events.map((e) => [e.type, e.quantityDelta])).toEqual([['replace', -20]]);
    expect(await undo(result.shopping.removedGroupId as string)).toEqual({ ok: true });
    expect(await h.db.batches.get('b_paracetamol')).toMatchObject({ deletedAt: null, quantity: 20 });
    const live = (await h.db.batches.where('productId').equals('p_paracetamol').toArray()).filter((b) => b.deletedAt === null);
    expect(live.map((b) => b.quantity).sort()).toEqual([20, 20]);
  });

  it('a line that has not expired keeps its batch; a gap line removes nothing', async () => {
    const leite = await addStockForLine(
      { kind: 'known', productId: 'p_leite', expiry: { type: 'month', month: '2027-06' }, quantity: 2, locationId: 'loc_pantry' },
      'rep_p_leite',
    );
    expect(leite.shopping).toMatchObject({ removedGroupId: null, removed: [] });
    expect(leite.shopping.kept).toContainEqual({ quantity: 2, expiryDate: '2026-11-28' });
    expect((await h.db.batches.get('b_leite_a'))?.deletedAt).toBeNull();
    await setChecked('water_home', true);
    const water = await addStockForLine(
      { kind: 'known', productId: 'p_agua15', expiry: { type: 'month', month: '2028-06' }, quantity: 12, locationId: 'loc_garage' },
      'water_home',
    );
    expect(water.shopping.removedGroupId).toBeNull();
    expect((await row('water_home'))?.deletedAt).not.toBeNull();
  });

  it('a failed save changes nothing', async () => {
    await setChecked('rep_p_paracetamol', true);
    await expect(
      addStockForLine({ kind: 'known', productId: 'p_paracetamol', expiry: { type: 'none' }, quantity: 0, locationId: 'loc_bathroom' }, 'rep_p_paracetamol'),
    ).rejects.toThrow();
    expect((await row('rep_p_paracetamol'))?.deletedAt).toBeNull();
    expect((await h.db.batches.get('b_paracetamol'))?.deletedAt).toBeNull();
  });
});
