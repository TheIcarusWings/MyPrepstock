// SPDX-License-Identifier: GPL-3.0-only
// Reminders and go-bags (docs/design/go-bag.md G 7.1): bag batches take part in the existing expiry
// reminders with unchanged keys and ids; a grouped body says how many items are in bags; the kit
// review body names the bags; the budget of 60 holds with bag batches; a reminder whose batches are
// all in one bag opens Expiring on that bag.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n, loadNamespaces, setLanguage } from '../../i18n';
import { planReminders, selectForBudget, type PlanInput } from '../../domain/reminders';
import { LOCATION_BAG_DEFAULTS, type Batch, type Location } from '../../domain/types';
import { makeBatch } from '../../../tests/fixtures/sample-household';
import { bagBatches, bagLocations, sampleBagData } from '../../../tests/fixtures/sample-household-bag';
import { routeOf } from './scheduler';
import { reminderText } from './text';

beforeAll(async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['notifications']);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

const plainLocations: Location[] = bagLocations.map((l) => ({ ...l, ...LOCATION_BAG_DEFAULTS }));

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    today: '2026-11-24',
    nowLocal: '2026-11-24T10:00',
    settings: sampleBagData.settings,
    batches: bagBatches,
    products: sampleBagData.products,
    locations: bagLocations,
    nextKitReviewOn: '2027-03-12',
    ...over,
  };
}

const ctx = (batches: readonly Batch[] = bagBatches, locations: readonly Location[] = bagLocations) => ({
  language: 'en' as const,
  settings: sampleBagData.settings,
  products: sampleBagData.products,
  batches,
  locations,
});

describe('reminders with go-bags (G 7.1)', () => {
  it('plans the same keys and ids for fixture B as for the same batches in plain locations', () => {
    const withBags = planReminders(input()).map((d) => d.key);
    const plain = planReminders(input({ locations: plainLocations })).map((d) => d.key);
    expect(withBags).toEqual(plain);
    expect(withBags).toContain('exp:2026-12-20:7'); // Barras energéticas in the Go-bag
  });

  it('a one-batch body names the bag as its place', () => {
    const draft = planReminders(input()).find((d) => d.key === 'exp:2026-12-20:7');
    expect(draft).toBeDefined();
    expect(reminderText(draft!, ctx()).body).toBe('12 bars in Go bag expire in 7 days.');
  });

  it('a grouped body says how many items are in a bag', () => {
    const extra = makeBatch('b_atum_bag', { productId: 'p_atum', locationId: 'loc_go_bag', quantity: 2, expiryDate: '2026-12-20', expiryPrecision: 'day' });
    const batches = [...bagBatches, extra];
    const draft = planReminders(input({ batches })).find((d) => d.key === 'exp:2026-12-20:7');
    expect(draft?.batchIds.length).toBe(2);
    expect(reminderText(draft!, ctx(batches)).body).toMatch(/expire in 7 days\. 2 are in the Go bag\.$/);
    // Spread over the Pantry and two bags: "1 is in bags." is not said for one bag.
    const pantry = makeBatch('b_atum_p', { productId: 'p_leite', locationId: 'loc_pantry', quantity: 1, expiryDate: '2026-12-20', expiryPrecision: 'day' });
    const groupBatches = [...bagBatches, pantry];
    const mixed = planReminders(input({ batches: groupBatches })).find((d) => d.key === 'exp:2026-12-20:7');
    expect(reminderText(mixed!, ctx(groupBatches)).body).toMatch(/1 is in the Go bag\.$/);
  });

  it('the kit review body mentions one bag by name, or the number of bags', () => {
    const kit = planReminders(input()).find((d) => d.kind === 'kitReview');
    expect(reminderText(kit!, ctx()).body).toBe('Check quantities, dates, water and batteries, and the Go bag. About 10 minutes.');
    const car: Location = { ...(bagLocations[2] as Location), id: 'loc_car', nameKey: null, name: 'Car kit', sortOrder: 5, bagType: 'car', countsTowardHome: false };
    expect(reminderText(kit!, ctx(bagBatches, [...bagLocations, car])).body).toBe(
      'Check quantities, dates, water and batteries, and your 2 bags. About 10 minutes.',
    );
    expect(reminderText(kit!, ctx(bagBatches, plainLocations)).body).toBe('Check quantities, dates, water and batteries. About 10 minutes.');
  });

  it('a reminder whose batches are all in one bag opens Expiring on that bag', () => {
    const draft = planReminders(input()).find((d) => d.key === 'exp:2026-12-20:7');
    expect(routeOf(draft!, { batches: bagBatches, locations: bagLocations })).toBe('/tabs/expiring?scope=bag:loc_go_bag');
    const pantryDraft = planReminders(input()).find((d) => d.batchIds.includes('b_leite_b'));
    expect(routeOf(pantryDraft!, { batches: bagBatches, locations: bagLocations })).toBe('/tabs/expiring');
  });

  it('the budget of 60 holds with 80 batches, 30 of them in two bags, the kit review pinned', () => {
    const car: Location = { ...(bagLocations[2] as Location), id: 'loc_car', nameKey: null, name: 'Car kit', sortOrder: 5, bagType: 'car', countsTowardHome: false };
    const many: Batch[] = Array.from({ length: 80 }, (_, i) =>
      makeBatch(`b${i}`, {
        productId: 'p_atum',
        locationId: i < 15 ? 'loc_go_bag' : i < 30 ? 'loc_car' : 'loc_pantry',
        quantity: 1,
        expiryDate: `2028-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
        expiryPrecision: 'day',
      }),
    );
    const plan = planReminders(input({ batches: many, locations: [...bagLocations, car] }));
    const { selected, truncated } = selectForBudget(plan);
    expect(selected).toHaveLength(60);
    expect(selected[0]?.kind).toBe('kitReview');
    expect(truncated).toBe(true);
  });
});
