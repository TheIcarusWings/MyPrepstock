// SPDX-License-Identifier: GPL-3.0-only
// Go-bag operations (docs/design/go-bag.md G 5, G 11 "Data / operations") on the go-bag fixture
// (Appendix B): saveLocation defaults by type, setBagFlag keeps the fields, moveUnits splits,
// merges, writes events and undoes, a bag with batches cannot be deleted, completeOnboarding flags
// or creates the bag, and addStock reports the bag cover.
import { beforeEach, describe, expect, it } from 'vitest';
import { sampleBagExportData } from '../../../tests/fixtures/sample-household-bag';
import { type Harness, setupData } from '../../test/dataHarness';
import { replaceAll } from '../dump';
import { DataError } from '../errors';
import { locationsRepository } from '../repositories/locations';
import { addStock, completeOnboarding, moveUnits, saveLocation, setBagFlag, undo } from '.';

let h: Harness;
beforeEach(async () => {
  h = await setupData();
  await replaceAll(sampleBagExportData());
});

const liveIn = async (locationId: string) =>
  (await h.db.batches.where('locationId').equals(locationId).toArray()).filter((b) => b.deletedAt === null);

describe('saveLocation', () => {
  it('a new car kit defaults to not counting at home; a new home bag counts', async () => {
    const car = await saveLocation({ name: 'Car kit', isBag: true, bagType: 'car', people: { adults: 2, children: 0 } });
    expect(car).toMatchObject({ isBag: true, bagType: 'car', countsTowardHome: false, targetHours: 72, includePets: false, checklist: 'preset', keptIn: null });
    const home = await saveLocation({ name: 'Work bag', isBag: true, bagType: 'home' });
    expect(home.countsTowardHome).toBe(true);
    const plain = await saveLocation({ name: 'Attic' });
    expect(plain).toMatchObject({ isBag: false, countsTowardHome: true });
    expect(car.sortOrder).toBeGreaterThan(3);
  });

  it('an edit is one change-log row with updatedAt stamped; an explicit countsTowardHome wins on create', async () => {
    const before = await h.db.changeLog.count();
    h.clock.advance(60_000);
    const edited = await saveLocation({ id: 'loc_go_bag', targetHours: 168, keptIn: '  ' });
    expect(edited).toMatchObject({ targetHours: 168, keptIn: null, nameKey: 'goBag', name: null });
    expect(edited.updatedAt).toBe(h.clock.now());
    expect(await h.db.changeLog.count()).toBe(before + 1);
    const odd = await saveLocation({ name: 'Garage car', isBag: true, bagType: 'car', countsTowardHome: true });
    expect(odd.countsTowardHome).toBe(true);
  });

  it('invalid values are refused by the write path', async () => {
    await expect(saveLocation({ id: 'loc_go_bag', targetHours: 0 })).rejects.toThrow(/targetHours/);
    await expect(saveLocation({ id: 'loc_go_bag', people: { adults: 0, children: 0 } })).rejects.toThrow(/people/);
    await expect(saveLocation({ id: 'loc_go_bag', keptIn: 'x'.repeat(61) })).rejects.toThrow(/keptIn/);
    await expect(saveLocation({ name: 'pantry ' })).resolves.toBeDefined(); // the seeded Pantry has no typed name
    await expect(saveLocation({ name: 'Attic' })).resolves.toBeDefined();
    await expect(saveLocation({ name: 'attic' })).rejects.toThrow(/name/);
  });
});

describe('setBagFlag', () => {
  it('turning the flag off keeps every bag field, so turning it on restores the bag', async () => {
    const off = await setBagFlag('loc_go_bag', false);
    expect(off).toMatchObject({ isBag: false, keptIn: 'Hall, by the front door', targetHours: 72, countsTowardHome: true });
    const on = await setBagFlag('loc_go_bag', true);
    expect(on).toMatchObject({ isBag: true, keptIn: 'Hall, by the front door' });
    expect((await liveIn('loc_go_bag')).length).toBe(6);
  });
});

describe('moveUnits', () => {
  it('a whole batch moves, merging on collision; part of a batch is split; one groupId; Undo restores both', async () => {
    // 2 of the 5 Pantry bottles of Água 0.5 L into the bag: they merge into the bag's batch (same date).
    const g = await moveUnits([{ batchId: 'b_agua05_pantry', count: 2 }], 'loc_go_bag');
    expect((await h.db.batches.get('b_agua05_pantry'))?.quantity).toBe(3);
    expect((await h.db.batches.get('b_agua05_bag'))?.quantity).toBe(8);
    const events = await h.db.stockEvents.where('groupId').equals(g).toArray();
    expect(events.map((e) => [e.batchId, e.type, e.quantityDelta]).sort()).toEqual([
      ['b_agua05_bag', 'move', 2],
      ['b_agua05_pantry', 'move', -2],
    ]);
    expect(await undo(g)).toEqual({ ok: true });
    expect((await h.db.batches.get('b_agua05_pantry'))?.quantity).toBe(5);
    expect((await h.db.batches.get('b_agua05_bag'))?.quantity).toBe(6);
  });

  it('the whole of a batch with no collision changes its location, with previousLocationId', async () => {
    const g = await moveUnits([{ batchId: 'b_atum', count: 10 }], 'loc_go_bag');
    const b = await h.db.batches.get('b_atum');
    expect(b).toMatchObject({ locationId: 'loc_go_bag', quantity: 10, deletedAt: null });
    const [e] = await h.db.stockEvents.where('groupId').equals(g).toArray();
    expect(e).toMatchObject({ type: 'move', quantityDelta: 0, previousLocationId: 'loc_pantry' });
    await undo(g);
    expect((await h.db.batches.get('b_atum'))?.locationId).toBe('loc_pantry');
  });

  it('part of a batch with no collision creates a new batch in the bag', async () => {
    const g = await moveUnits([{ batchId: 'b_atum', count: 4 }, { batchId: 'b_grao', count: 0 }], 'loc_go_bag');
    expect((await h.db.batches.get('b_atum'))?.quantity).toBe(6);
    const moved = (await liveIn('loc_go_bag')).find((b) => b.productId === 'p_atum');
    expect(moved).toMatchObject({ quantity: 4, expiryDate: '2029-09-30', expiryPrecision: 'month' });
    await undo(g);
    expect((await liveIn('loc_go_bag')).some((b) => b.productId === 'p_atum')).toBe(false);
  });

  it('a count out of range is refused and nothing changes', async () => {
    await expect(moveUnits([{ batchId: 'b_atum', count: 11 }], 'loc_go_bag')).rejects.toThrow(RangeError);
    expect((await h.db.batches.get('b_atum'))?.quantity).toBe(10);
  });
});

describe('deleting a bag (G 2.2)', () => {
  it('is refused while it holds batches; the bag fields stay on the tombstone', async () => {
    await expect(locationsRepository.remove('loc_go_bag')).rejects.toBeInstanceOf(DataError);
    for (const b of await liveIn('loc_go_bag')) await moveUnits([{ batchId: b.id, count: b.quantity }], 'loc_pantry');
    await locationsRepository.remove('loc_go_bag');
    expect(await h.db.locations.get('loc_go_bag')).toMatchObject({ isBag: true, keptIn: 'Hall, by the front door', deletedAt: expect.any(String) });
    expect((await h.db.batches.toArray()).filter((b) => b.deletedAt === null)).toHaveLength(27 - 1); // Água 0.5 L merged in the Pantry
  });
});

describe('completeOnboarding (G 5)', () => {
  beforeEach(async () => {
    h = await setupData();
  });

  it('without a go-bag: only onboardingCompletedAt', async () => {
    await completeOnboarding({ keepsGoBag: false, goBagName: 'Go-bag' });
    expect((await h.db.settings.get('settings'))?.onboardingCompletedAt).toBe(h.clock.now());
    expect((await h.db.locations.toArray()).some((l) => l.isBag)).toBe(false);
  });

  it('with a go-bag: the seeded Go-bag becomes a 72-hour home bag for everyone, in the same transaction', async () => {
    const before = await h.db.changeLog.count();
    await completeOnboarding({ keepsGoBag: true, goBagName: 'Go-bag' });
    expect(await h.db.locations.get('loc_go_bag')).toMatchObject({ isBag: true, bagType: 'home', targetHours: 72, people: null, countsTowardHome: true });
    expect(await h.db.changeLog.count()).toBe(before + 2);
  });

  it('with the seeded Go-bag deleted: a new location named from the translation is created', async () => {
    await locationsRepository.remove('loc_go_bag');
    await completeOnboarding({ keepsGoBag: true, goBagName: 'Mochila de emergência' });
    const bags = (await h.db.locations.toArray()).filter((l) => l.deletedAt === null && l.isBag);
    expect(bags).toHaveLength(1);
    expect(bags[0]).toMatchObject({ name: 'Mochila de emergência', nameKey: null, targetHours: 72 });
  });
});

describe('addStock into a bag (G 5, G 8.5)', () => {
  it('6 × Água 0.5 L into the Go-bag: bag 8 → 12 hours of 72, home water 5.2 → 5.5 days', async () => {
    const r = await addStock({ kind: 'known', productId: 'p_agua05', expiry: { type: 'month', month: '2027-06' }, quantity: 6, locationId: 'loc_go_bag' });
    expect(r.merge).toMatchObject({ action: 'merge', batchId: 'b_agua05_bag', quantityBefore: 6, quantityAfter: 12 });
    expect(r.bagCover).toMatchObject({
      bagId: 'loc_go_bag',
      targetHours: 72,
      waterTarget: 27000,
      homeCounts: true,
      before: { coverHours: 8, waterHours: 8, waterStock: 3000 },
      after: { coverHours: 12, waterHours: 16, waterStock: 6000, limiting: ['food'] },
    });
    expect(r.coverLine).toMatchObject({ type: 'water', daysBefore: 5.2, daysAfter: 5.5, stockAfter: 55500 });
  });

  it('into a bag that does not count at home: no home line', async () => {
    await saveLocation({ id: 'loc_go_bag', countsTowardHome: false });
    const r = await addStock({ kind: 'known', productId: 'p_agua05', expiry: { type: 'month', month: '2027-06' }, quantity: 6, locationId: 'loc_go_bag' });
    expect(r.bagCover?.homeCounts).toBe(false);
    expect(r.coverLine).toEqual({ type: 'unchanged' });
  });

  it('into a plain location: no bag line', async () => {
    const r = await addStock({ kind: 'known', productId: 'p_agua05', expiry: { type: 'month', month: '2027-06' }, quantity: 1, locationId: 'loc_pantry' });
    expect(r.bagCover).toBeNull();
  });
});
