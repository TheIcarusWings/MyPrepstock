// SPDX-License-Identifier: GPL-3.0-only
// Final review of schema versions 2 and 3 (go-bags, label check and batches): Undo of an action
// that wrote more than one event on the same batch (docs/architecture.md 4.8, go-bag G 5,
// label-check.md §6.5).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { beforeEach, describe, expect, it } from 'vitest';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { saveLocation } from './bags';
import { addStock, deleteProduct, moveUnits, undo, useStock } from '.';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
  await loadSample();
});

const liveOf = async (productId: string) =>
  (await h.db.batches.where('productId').equals(productId).toArray()).filter((b) => b.deletedAt === null);
const shape = async (productId: string) =>
  (await liveOf(productId))
    .map((b) => `${b.locationId}:${b.expiryDate}:${b.expiryPrecision}:${b.quantity}`)
    .sort();

const tuna = (locationId: string, quantity: number) =>
  addStock({ kind: 'known', productId: 'p_atum', expiry: { type: 'month', month: '2030-01' }, quantity, locationId });

describe('Undo of one action with several events on one batch', () => {
  it('moving the same date from two places into a bag is undone exactly', async () => {
    await tuna('loc_pantry', 3);
    await tuna('loc_garage', 4);
    const before = await shape('p_atum');
    const [pantry, garage] = (await liveOf('p_atum'))
      .filter((b) => b.expiryDate === '2030-01-31')
      .sort((a, b) => a.quantity - b.quantity);
    h.clock.advance(60_000);
    const groupId = await moveUnits(
      [
        { batchId: pantry?.id as string, count: 3 },
        { batchId: garage?.id as string, count: 4 },
      ],
      'loc_go_bag',
    );
    expect(await shape('p_atum')).toContain('loc_go_bag:2030-01-31:month:7');
    h.clock.advance(3_000);
    expect(await undo(groupId)).toEqual({ ok: true });
    expect(await shape('p_atum')).toEqual(before);
  });

  it('deleting an item after a multi-line move: its Undo restores the moved state, the older move is then refused', async () => {
    await tuna('loc_pantry', 3);
    await tuna('loc_garage', 4);
    const before = await shape('p_atum');
    const lines = (await liveOf('p_atum'))
      .filter((b) => b.expiryDate === '2030-01-31')
      .map((b) => ({ batchId: b.id, count: b.quantity }));
    h.clock.advance(60_000);
    const moved = await moveUnits(lines, 'loc_go_bag');
    const afterMove = await shape('p_atum');
    h.clock.advance(60_000);
    const deleted = await deleteProduct('p_atum');
    expect(await liveOf('p_atum')).toHaveLength(0);
    h.clock.advance(1_000);
    expect(await undo(deleted)).toEqual({ ok: true });
    expect(await shape('p_atum')).toEqual(afterMove);
    // The batches were written again by the delete and its Undo, so the older move is refused
    // (changed), not half applied; nothing moves.
    h.clock.advance(1_000);
    expect(await undo(moved)).toEqual({ ok: false, reason: 'changed' });
    expect(await shape('p_atum')).toEqual(afterMove);
    expect(before).not.toEqual(afterMove);
  });

  it('three places merged into one bag batch: Undo neither duplicates nor loses a unit', async () => {
    const attic = await saveLocation({ name: 'Attic' });
    await tuna('loc_pantry', 3);
    await tuna('loc_garage', 4);
    await tuna(attic.id, 5);
    const before = await shape('p_atum');
    const total = (await liveOf('p_atum')).reduce((s, b) => s + b.quantity, 0);
    const lines = (await liveOf('p_atum'))
      .filter((b) => b.expiryDate === '2030-01-31')
      .map((b) => ({ batchId: b.id, count: b.quantity }));
    const groupId = await moveUnits(lines, 'loc_go_bag');
    expect(await shape('p_atum')).toContain('loc_go_bag:2030-01-31:month:12');
    expect(await undo(groupId)).toEqual({ ok: true });
    expect(await shape('p_atum')).toEqual(before);
    expect((await liveOf('p_atum')).reduce((s, b) => s + b.quantity, 0)).toBe(total);
  });

  it('two lines of one add that land on the same batch are both taken back', async () => {
    const before = await shape('p_atum');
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
    expect(await undo(r.groupId)).toEqual({ ok: true });
    expect(await shape('p_atum')).toEqual(before);
  });

  it('is still refused once the merged batch changed after the move', async () => {
    await tuna('loc_pantry', 3);
    await tuna('loc_garage', 4);
    const lines = (await liveOf('p_atum'))
      .filter((b) => b.expiryDate === '2030-01-31')
      .map((b) => ({ batchId: b.id, count: b.quantity }));
    const groupId = await moveUnits(lines, 'loc_go_bag');
    h.clock.advance(1_000);
    const bagBatch = (await liveOf('p_atum')).find((b) => b.locationId === 'loc_go_bag');
    await useStock('p_atum', 1, { batchId: bagBatch?.id as string });
    expect(await undo(groupId)).toEqual({ ok: false, reason: 'changed' });
  });
});
