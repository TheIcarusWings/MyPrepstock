// SPDX-License-Identifier: GPL-3.0-only
// Go-bag operations (docs/design/go-bag.md G 5): create or edit a location with its bag fields,
// switch the bag flag, move some units of a batch into another location (with Undo), and the
// onboarding answer "Do you keep a go-bag?". Each is one read-write transaction through the write
// path, so every edit is one change-log row with `updatedAt` stamped.
import { countsTowardHomeDefault } from '../../domain/bag';
import { mergeKeysEqual } from '../../domain/stock';
import {
  LOCATION_BAG_DEFAULTS,
  SETTINGS_ID,
  type BagChecklist,
  type BagPeople,
  type BagType,
  type Id,
  type Location,
} from '../../domain/types';
import { getClock, getDb, nextId } from '../context';
import { DataError } from '../errors';
import { runWrite, write } from '../write';
import { liveBatch, liveBatchesOf, placeUnits, saveBatch, writeEvent } from './internal';

export interface LocationInput {
  /** Absent: a new location. */
  id?: Id;
  /** The typed name. For an existing seeded location, `undefined` keeps its translated name. */
  name?: string;
  isBag?: boolean;
  bagType?: BagType;
  keptIn?: string | null;
  targetHours?: number;
  people?: BagPeople | null;
  includePets?: boolean;
  /** On create, defaults to `bagType === 'home'` (Q22). */
  countsTowardHome?: boolean;
  checklist?: BagChecklist;
}

/**
 * Creates or updates a location with its bag fields (Bag setup, Settings › Locations). Validation
 * is the write path's (`domain/validation.ts`, G 2.1). On create, `countsTowardHome` follows the
 * type unless the input sets it.
 */
export function saveLocation(input: LocationInput): Promise<Location> {
  return runWrite(async () => {
    const db = getDb();
    const pick = <K extends keyof LocationInput>(key: K) => (input[key] !== undefined ? { [key]: input[key] } : {});
    const bagFields = {
      ...pick('isBag'),
      ...pick('bagType'),
      ...pick('keptIn'),
      ...pick('targetHours'),
      ...pick('people'),
      ...pick('includePets'),
      ...pick('countsTowardHome'),
      ...pick('checklist'),
    } as Partial<Location>;
    if (input.id) {
      const current = await db.locations.get(input.id);
      if (!current || current.deletedAt !== null) throw new DataError('notFound', `locations/${input.id}`);
      // A seeded location keeps its translated name until the user types a new one.
      const named = input.name !== undefined ? { name: input.name, nameKey: null } : {};
      return write('locations', { ...current, ...named, ...bagFields });
    }
    const name = (input.name ?? '').trim();
    if (name === '') throw new DataError('invalidOperation', 'a new location needs a name');
    const all = await db.locations.toArray();
    const sortOrder = all.reduce((m, l) => Math.max(m, l.sortOrder + 1), 0);
    const bagType = input.bagType ?? 'home';
    return write('locations', {
      id: nextId(),
      nameKey: null,
      name,
      sortOrder,
      ...LOCATION_BAG_DEFAULTS,
      countsTowardHome: countsTowardHomeDefault(bagType),
      ...bagFields,
      bagType,
    });
  });
}

/** G 2.1 rule 1: only the flag changes, so turning it on again restores the bag as it was. */
export function setBagFlag(locationId: Id, on: boolean): Promise<Location> {
  return runWrite(async () => {
    const current = await getDb().locations.get(locationId);
    if (!current || current.deletedAt !== null) throw new DataError('notFound', `locations/${locationId}`);
    if (current.isBag === on) return current;
    return write('locations', { ...current, isBag: on });
  });
}

export interface MoveLine {
  batchId: Id;
  count: number;
}

/**
 * Moves `count` units (1 ≤ count ≤ quantity) of each batch to `toLocationId` (G 5): the whole
 * batch is `moveBatch`; part of it is split off as in `refill` (§8.8 rule 5) and merged per §8.6.
 * One `move` event per touched batch, all sharing one groupId, so Undo restores every line.
 */
export function moveUnits(lines: readonly MoveLine[], toLocationId: Id): Promise<Id> {
  return runWrite(async () => {
    const db = getDb();
    const target = await db.locations.get(toLocationId);
    if (!target || target.deletedAt !== null) throw new DataError('notFound', `locations/${toLocationId}`);
    const groupId = nextId();
    for (const line of lines) {
      if (line.count === 0) continue;
      const b = await liveBatch(line.batchId);
      if (!Number.isInteger(line.count) || line.count < 1 || line.count > b.quantity) throw new RangeError('count out of range');
      if (b.locationId === toLocationId) continue;
      const dates = { expiryDate: b.expiryDate, expiryPrecision: b.expiryPrecision, filledOn: b.filledOn };
      const others = (await liveBatchesOf(b.productId)).filter((x) => x.id !== b.id);
      const collides = others.some((x) => mergeKeysEqual(x, { ...b, locationId: toLocationId }));
      if (line.count === b.quantity && !collides) {
        const written = await write('batches', { ...b, locationId: toLocationId, snoozedUntil: null });
        await writeEvent({ groupId, batch: written, type: 'move', quantityBefore: b.quantity, quantityDelta: 0, previousLocationId: b.locationId, previousFilledOn: b.filledOn });
        continue;
      }
      const source = await saveBatch(b, b.quantity - line.count);
      await writeEvent({ groupId, batch: source, type: 'move', quantityBefore: b.quantity, quantityDelta: -line.count, previousFilledOn: b.filledOn });
      await placeUnits({ groupId, productId: b.productId, locationId: toLocationId, dates, quantity: line.count, type: 'move', exclude: b.id });
    }
    return groupId;
  });
}

/**
 * Finishes onboarding (G 5): sets `onboardingCompletedAt` once and, when the user keeps a go-bag,
 * flags the seeded Go-bag (or creates one named `goBagName` when it was deleted), in one transaction.
 */
export function completeOnboarding(options: { keepsGoBag: boolean; goBagName: string }): Promise<void> {
  return runWrite(async () => {
    const db = getDb();
    const settings = await db.settings.get(SETTINGS_ID);
    if (!settings) throw new DataError('notSeeded', 'settings missing');
    if (settings.onboardingCompletedAt === null) {
      await write('settings', { ...settings, onboardingCompletedAt: getClock().now() });
    }
    if (!options.keepsGoBag) return;
    const bagFields = { ...LOCATION_BAG_DEFAULTS, isBag: true, bagType: 'home' as const, targetHours: 72, people: null, countsTowardHome: true };
    const seeded = await db.locations.get('loc_go_bag');
    if (seeded && seeded.deletedAt === null) {
      if (!seeded.isBag) await write('locations', { ...seeded, ...bagFields, keptIn: seeded.keptIn });
      return;
    }
    const all = await db.locations.toArray();
    if (all.some((l) => l.deletedAt === null && l.isBag)) return;
    const taken = all.find((l) => l.deletedAt === null && l.name?.toLocaleLowerCase() === options.goBagName.toLocaleLowerCase());
    if (taken) {
      await write('locations', { ...taken, ...bagFields, keptIn: taken.keptIn });
      return;
    }
    const sortOrder = all.reduce((m, l) => Math.max(m, l.sortOrder + 1), 0);
    await write('locations', { id: nextId(), nameKey: null, name: options.goBagName, sortOrder, ...bagFields });
  });
}

/**
 * Dismisses the split suggestion of a bag on this device (G 8.9 item 6). `signature` is the bag's
 * `splitSignature`: the suggestion comes back when it changes. Device-local: no change-log row.
 */
export async function dismissBagSplit(bagId: Id, signature: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get('bagSplitDismissed');
    const current = (row?.value as Record<Id, string> | undefined) ?? {};
    await db.meta.put({ key: 'bagSplitDismissed', value: { ...current, [bagId]: signature } });
  });
}
