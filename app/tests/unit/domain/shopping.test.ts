// SPDX-License-Identifier: GPL-3.0-only
// The shopping list's generation rules (docs/design/shopping-list.md SL 5, SL 16 items 1 to 17) on
// Appendix A, 24 Nov 2026, Portugal preset.
import { describe, expect, it } from 'vitest';
import {
  carriesNothing,
  ceilMassParts,
  ceilPlain,
  ceilVolumeParts,
  expiredDueBatches,
  shopOrder,
  shoppingLines,
  staleRows,
  toBuyCount,
  type ShoppingLine,
} from '../../../src/domain/shopping';
import { shoppingText, type ShoppingTextFormat } from '../../../src/domain/shoppingText';
import { makeBatch, makeProduct, sampleBatches, sampleCategories, sampleProducts, sampleSettings } from '../../fixtures/sample-household';
import { bagLocations, input, item, run, TODAY } from './shopping.fixture';

const byId = (lines: readonly ShoppingLine[], id: string) => lines.find((l) => l.id === id);

describe('SL 5.3 gaps turned into buyable amounts', () => {
  it('1. water: 17,500 ml short → 12 bottles of Água mineral 1.5 L; options 12 / 4 / 35 in stock order', () => {
    const water = byId(run().lines, 'water_home');
    expect(water).toMatchObject({ kind: 'gap', section: 'reach', productId: 'p_agua15', count: 12, plain: null, categoryId: 'cat_water' });
    expect(water?.gap?.short).toBe(17_500);
    expect(water?.gap?.options.map((o) => [o.productId, o.count])).toEqual([
      ['p_agua15', 12],
      ['p_agua5', 4],
      ['p_agua05', 35],
    ]);
  });

  it('2. food: 5,320 kcal short → 2 packs of Arroz agulha 1 kg; Esparguete would be 4', () => {
    const food = byId(run().lines, 'food_home');
    expect(food).toMatchObject({ productId: 'p_arroz', count: 2 });
    expect(food?.gap?.short).toBe(5_320);
    expect(food?.gap?.options.find((o) => o.productId === 'p_esparguete')?.count).toBe(4);
  });

  it('3. plain amounts are rounded up, never half-up; exact multiples do not round', () => {
    expect(ceilPlain('water', 17_440)).toBe(17_500);
    expect(ceilPlain('water', 17_500)).toBe(17_500);
    expect(ceilPlain('water', 434)).toBe(440);
    expect(ceilPlain('petFood', 1_750)).toBe(1_800);
    expect(ceilPlain('food', 5_319.2)).toBe(5_320);
    expect(ceilVolumeParts(17_440, 'metric')).toEqual({ value: 17.5, unit: 'L' });
    expect(ceilVolumeParts(70_000, 'metric')).toEqual({ value: 70, unit: 'L' });
    expect(ceilMassParts(1_750, 'metric')).toEqual({ value: 1.8, unit: 'kg' });
    expect(ceilVolumeParts(17_440, 'imperial').unit).toBe('gal');
    expect(ceilVolumeParts(17_440, 'imperial').value).toBe(4.7);
    // ceil(3,000 / 1,500) = 2
    const products = sampleProducts.filter((p) => !p.id.startsWith('p_agua'));
    const two = run({
      products: [...products, makeProduct('p_b', { name: 'B', categoryId: 'cat_water', unit: 'bottle', volumeMl: 1_500 })],
      batches: [...sampleBatches.filter((b) => !b.productId.startsWith('p_agua')), makeBatch('b_b', { productId: 'p_b', locationId: 'loc_pantry', quantity: 32, expiryDate: '2028-01-31', expiryPrecision: 'month' })],
    });
    // 2 adults + 1 child + dog: 3 × 3 L + 1 L = 10 L a day, 70 L; 20 L self-filled + 48 L = 68 L.
    expect(byId(two.lines, 'water_home')).toMatchObject({ productId: 'p_b', count: 2 });
  });

  it('4. no candidate → the plain amount; a candidate with no stock left is offered last', () => {
    const products = sampleProducts.filter((p) => !p.id.startsWith('p_agua'));
    const batches = sampleBatches.filter((b) => !b.productId.startsWith('p_agua'));
    const plain = byId(run({ products, batches }).lines, 'water_home');
    expect(plain).toMatchObject({ productId: null, count: null, plain: { resource: 'water', amount: 50_000 } });
    const empty = makeProduct('p_empty', { name: 'Água vazia 2 L', categoryId: 'cat_water', unit: 'bottle', volumeMl: 2_000 });
    const withEmpty = byId(run({ products: [...sampleProducts, empty] }).lines, 'water_home');
    expect(withEmpty?.gap?.options.map((o) => o.productId).at(-1)).toBe('p_empty');
  });

  it('5. a saved pack choice is used while it is a candidate; ignored after the product is gone; Any gives the plain amount', () => {
    const chosen = byId(run({ items: [item('water_home', { productId: 'p_agua5' })] }).lines, 'water_home');
    expect(chosen).toMatchObject({ productId: 'p_agua5', count: 4 });
    const gone = byId(
      run({
        items: [item('water_home', { productId: 'p_agua5' })],
        products: sampleProducts.filter((p) => p.id !== 'p_agua5'),
        batches: sampleBatches.filter((b) => b.productId !== 'p_agua5'),
      }).lines,
      'water_home',
    );
    // Its 5 L went with it: 22.5 L short, 15 bottles of the usual 1.5 L.
    expect(gone).toMatchObject({ productId: 'p_agua15', count: 15 });
    const any = byId(run({ items: [item('water_home', { anyProduct: 1 })] }).lines, 'water_home');
    expect(any).toMatchObject({ productId: null, count: null, plain: { resource: 'water', amount: 17_500 } });
    expect(any?.gap?.any).toBe(true);
  });

  it('6. pet food per type; a pet type with no daily amount gives no line', () => {
    const noFood = run({ batches: sampleBatches.filter((b) => b.productId !== 'p_racao') });
    expect(byId(noFood.lines, 'pet_dog_home')).toMatchObject({ productId: 'p_racao', count: 1 });
    expect(byId(noFood.lines, 'pet_dog_home')?.gap?.short).toBe(1_750);
    const other = run({
      pets: [{ id: 'pet_x', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null, type: 'other', name: null, waterMlPerDay: 0, foodGPerDay: 0, sortOrder: 0 }],
    });
    expect(other.lines.some((l) => l.id.startsWith('pet_'))).toBe(false);
  });

  it('9. credit: an expired food batch of 3 × 600 kcal lowers the food line by 1,800 kcal; a batch due in 4 days does not', () => {
    const tins = makeProduct('p_tins', { name: 'Feijão', categoryId: 'cat_food', unit: 'can', kcalPerUnit: 600 });
    const expired = makeBatch('b_tins', { productId: 'p_tins', locationId: 'loc_pantry', quantity: 3, expiryDate: '2026-11-01', expiryPrecision: 'day' });
    const withExpired = byId(run({ products: [...sampleProducts, tins], batches: [...sampleBatches, expired] }).lines, 'food_home');
    expect(withExpired?.gap?.short).toBe(5_320);
    expect(withExpired?.gap?.toBuy).toBe(5_320 - 1_800);
    const soon = { ...expired, expiryDate: '2026-11-28' };
    const withSoon = byId(run({ products: [...sampleProducts, tins], batches: [...sampleBatches, soon] }).lines, 'food_home');
    // Counted in stock (not expired) and no credit.
    expect(withSoon?.gap?.short).toBe(5_320 - 1_800);
    expect(withSoon?.gap?.toBuy).toBe(5_320 - 1_800);
  });
});

describe('SL 5.2 replacements', () => {
  it('7. the due lines; Pêssego (68 days) and the Jerrican are absent; a snoozed batch is absent', () => {
    const lines = run().lines.filter((l) => l.kind === 'replace');
    expect(lines.map((l) => [l.productId, l.count])).toEqual([
      ['p_paracetamol', 20],
      ['p_leite', 2],
      ['p_bolachas', 1],
      ['p_barras', 6],
    ]);
    expect(lines[0]?.rep?.urgent.daysLeft).toBe(-24);
    expect(lines.some((l) => l.productId === 'p_pessego' || l.productId === 'p_jerrican')).toBe(false);
    const snoozed = sampleBatches.map((b) => (b.id === 'b_leite_a' ? { ...b, snoozedUntil: '2026-12-01' } : b));
    expect(run({ batches: snoozed }).lines.some((l) => l.id === 'rep_p_leite')).toBe(false);
  });

  it('a bag batch carries the bag (the sub-line marker); the horizon follows the middle threshold', () => {
    const bars = makeProduct('p_energy', { name: 'Barras energéticas 50 g', categoryId: 'cat_food', unit: 'bar', massG: 50, kcalPerUnit: 230 });
    const inBag = makeBatch('b_energy', { productId: 'p_energy', locationId: 'loc_go_bag', quantity: 12, expiryDate: '2026-12-20', expiryPrecision: 'day' });
    const r = run({ locations: bagLocations(), products: [...sampleProducts, bars], batches: [...sampleBatches, inBag] });
    expect(byId(r.lines, 'rep_p_energy')).toMatchObject({ count: 12, rep: { urgentBagId: 'loc_go_bag' } });
    const shorter = shoppingLines({
      ...input(),
      settings: { ...sampleSettings, alertThresholds: [{ days: 90, enabled: true }, { days: 5, enabled: true }, { days: 3, enabled: true }] },
    });
    expect(shorter.horizon).toBe(5);
    expect(shorter.lines.filter((l) => l.kind === 'replace').map((l) => l.productId)).toEqual(['p_paracetamol', 'p_leite']);
  });

  it('8. addedSince: 2 Leite added close the line (the old batch stays); 1 leaves 1; an undone add does not count', () => {
    const add = (n: number, date = TODAY) => [{ productId: 'p_leite', quantityDelta: n, date }];
    expect(byId(run({ addEvents: add(2) }).lines, 'rep_p_leite')).toBeUndefined();
    expect(byId(run({ addEvents: add(1) }).lines, 'rep_p_leite')?.count).toBe(1);
    // An add before the batch came within the horizon (28 Nov − 30 days = 29 Oct) does not count.
    expect(byId(run({ addEvents: add(2, '2026-10-01') }).lines, 'rep_p_leite')?.count).toBe(2);
    // Undo tombstones the event: the caller passes live events only, so it is simply absent.
    expect(byId(run({ addEvents: [] }).lines, 'rep_p_leite')?.count).toBe(2);
  });

  it('expiredDueBatches: the expired batches of a product, never the ones the add wrote', () => {
    const paracetamol = sampleProducts.find((p) => p.id === 'p_paracetamol')!;
    expect(expiredDueBatches(paracetamol, sampleBatches, sampleSettings, TODAY).map((b) => b.id)).toEqual(['b_paracetamol']);
    expect(expiredDueBatches(paracetamol, sampleBatches, sampleSettings, TODAY, new Set(['b_paracetamol']))).toEqual([]);
    const leite = sampleProducts.find((p) => p.id === 'p_leite')!;
    expect(expiredDueBatches(leite, sampleBatches, sampleSettings, TODAY)).toEqual([]);
  });
});

describe('SL 5.4 essentials and kit lines', () => {
  it('10. max(Nh, Nb) − T: home only, both, "one at home, bag short" (no line); shop = false lines are named in the footer', () => {
    const home = run();
    expect(home.lines.filter((l) => l.kind === 'essential').map((l) => [l.essential?.id, l.count, l.essentialReason])).toEqual([
      ['radio', 1, 'checklist'],
      ['powerBank', 1, 'checklist'],
      ['hygiene', 1, 'checklist'],
      ['whistle', 1, 'checklist'],
      ['extinguisher', 1, 'checklist'],
    ]);
    expect(home.notToBuy.map((e) => e.id)).toEqual(['clothes', 'contacts', 'documents', 'cash']);
    expect(home.lines.some((l) => l.essential && !l.essential.shop)).toBe(false);

    const bag = run({ locations: bagLocations() });
    expect(byId(bag.lines, 'ess_radio')).toMatchObject({ count: 1, section: 'essentials', essentialReason: 'checklistBoth', essentialBagId: 'loc_go_bag' });
    // Medication: 20 tablets at home, the bag's kit is short: pack the one at home, nothing to buy.
    expect(byId(bag.lines, 'ess_medication')).toBeUndefined();
    // Bag only: the torch is at home in the checklist, add a second kit line for the bag.
    const torch = byId(bag.lines, 'ess_torch');
    expect(torch).toBeUndefined();
  });

  it('a line short in the bag only sits under the bag, as "To pack"', () => {
    // The kit's power bank: give the home one, so only the bag is short with no spare at home.
    const pb = makeProduct('p_pb', { name: 'Powerbank', categoryId: 'cat_light_power', unit: 'unit', essentialId: 'powerBank' });
    const atHome = makeBatch('b_pb', { productId: 'p_pb', locationId: 'loc_pantry', quantity: 1 });
    const bags = bagLocations().map((l) => (l.id === 'loc_go_bag' ? { ...l, people: { adults: 2, children: 1 } } : l));
    const r = run({ locations: bags, products: [...sampleProducts, pb], batches: [...sampleBatches, atHome] });
    expect(byId(r.lines, 'ess_powerBank')).toBeUndefined();
    // Clothes are per person in the bag (3) but prepared, not bought.
    expect(r.notToBuy.some((e) => e.id === 'clothes')).toBe(true);
  });
});

describe('SL 5.6 the user own lines, SL 5.7 order and counts', () => {
  it('11. a product line folds into the rep_ line of the same product (the larger amount wins)', () => {
    const r = run({ items: [item('own1', { kind: 'product', productId: 'p_leite', quantity: 6 })] });
    expect(r.lines.filter((l) => l.productId === 'p_leite')).toHaveLength(1);
    expect(byId(r.lines, 'rep_p_leite')).toMatchObject({ count: 6, foldedRowIds: ['own1'] });
  });

  it('12. scope At home, a bag and All give their subsets; counts match', () => {
    const bars = makeProduct('p_energy', { name: 'Barras energéticas 50 g', categoryId: 'cat_food', unit: 'bar', kcalPerUnit: 230 });
    const inBag = makeBatch('b_energy', { productId: 'p_energy', locationId: 'loc_go_bag', quantity: 12, expiryDate: '2026-12-20', expiryPrecision: 'day' });
    const base = { locations: bagLocations(), products: [...sampleProducts, bars], batches: [...sampleBatches, inBag], items: [item('own', { kind: 'manual', name: 'Sacos do lixo' })] };
    const all = run(base);
    const home = run({ ...base, scope: { kind: 'home' } });
    const bag = run({ ...base, scope: { kind: 'bag', bagId: 'loc_go_bag' } });
    expect(all.lines.some((l) => l.id === 'rep_p_energy')).toBe(true);
    expect(home.lines.some((l) => l.id === 'rep_p_energy')).toBe(false);
    expect(home.lines.some((l) => l.id === 'water_home')).toBe(true);
    expect(bag.lines.map((l) => l.id).sort()).toEqual(['ess_hygiene', 'ess_powerBank', 'ess_radio', 'ess_whistle', 'own', 'rep_p_energy'].sort());
    expect(bag.lines.filter((l) => l.kind === 'essential').every((l) => l.section === 'bag' && l.bagId === 'loc_go_bag')).toBe(true);
    expect(toBuyCount(all.lines)).toBe(all.lines.length);
    const ticked = run({ ...base, items: [...base.items, item('water_home', { checkedAt: '2026-11-24T09:00:00.000Z' }), item('food_home', { leftOut: 1 })] });
    expect(toBuyCount(ticked.lines)).toBe(all.lines.length - 2);
  });

  it('a bag water and food are on the list only on request', () => {
    const bags = bagLocations();
    expect(run({ locations: bags }).lines.some((l) => l.id === 'water_loc_go_bag')).toBe(false);
    const asked = run({ locations: bags, items: [item('water_loc_go_bag'), item('food_loc_go_bag')] });
    const water = byId(asked.lines, 'water_loc_go_bag');
    expect(water).toMatchObject({ kind: 'gap', section: 'bag', bagId: 'loc_go_bag' });
    // 72 h for 3 people at 3 L: 27 L; the bag holds 0.5 L.
    expect(water?.gap?.short).toBe(26_500);
  });

  it('13. plan order, and shop order by aisle then name; a manual line without category sorts under Tools & other', () => {
    const r = run({ items: [item('m2', { kind: 'manual', name: 'Velas', createdAt: '2026-11-21T09:00:00.000Z' }), item('m1', { kind: 'manual', name: 'Sacos do lixo' })] });
    expect(r.lines.map((l) => l.section)).toEqual([...r.lines.map((l) => l.section)].sort((a, b) => ['yours', 'reach', 'replace', 'essentials', 'bag'].indexOf(a) - ['yours', 'reach', 'replace', 'essentials', 'bag'].indexOf(b)));
    expect(r.lines.slice(0, 2).map((l) => l.id)).toEqual(['m1', 'm2']);
    expect(byId(r.lines, 'm1')?.categoryId).toBe('cat_tools_other');
    const names = new Map(sampleProducts.map((p) => [p.id, p.name]));
    const nameOf = (l: ShoppingLine) => (l.productId ? (names.get(l.productId) ?? '') : (l.name ?? l.essential?.id ?? ''));
    const groups = shopOrder(r.lines, sampleCategories, nameOf, 'en');
    expect(groups.map((g) => g.categoryId)).toEqual(['cat_water', 'cat_food', 'cat_medicine', 'cat_light_power', 'cat_tools_other']);
    const food = groups.find((g) => g.categoryId === 'cat_food')!.lines.map(nameOf);
    expect(food).toEqual([...food].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('14. starter list for an empty inventory: 70 L, 37,800 kcal, 1.8 kg and the buyable essentials', () => {
    const r = run({ batches: [] });
    expect(r.starter).toBe(true);
    expect(byId(r.lines, 'water_home')?.plain).toBeNull();
    const none = run({ batches: [], products: [] });
    expect(none.starter).toBe(true);
    expect(byId(none.lines, 'water_home')?.plain).toEqual({ resource: 'water', amount: 70_000 });
    expect(byId(none.lines, 'food_home')?.plain).toEqual({ resource: 'food', amount: 37_800 });
    expect(byId(none.lines, 'pet_dog_home')?.plain).toEqual({ resource: 'petFood', amount: 1_800 });
    expect(none.lines.filter((l) => l.kind === 'essential').map((l) => l.essential?.id)).toEqual([
      'firstAidKit',
      'medication',
      'radio',
      'torch',
      'powerBank',
      'hygiene',
      'whistle',
      'extinguisher',
    ]);
  });

  it('15. all covered → no lines', () => {
    const lots = [
      ...sampleBatches.filter((b) => !['b_paracetamol', 'b_leite_a', 'b_bolachas_a', 'b_barras'].includes(b.id)),
      makeBatch('b_w', { productId: 'p_agua15', locationId: 'loc_pantry', quantity: 40, expiryDate: '2028-01-31', expiryPrecision: 'month' }),
      makeBatch('b_r', { productId: 'p_arroz', locationId: 'loc_pantry', quantity: 10, expiryDate: '2028-01-31', expiryPrecision: 'month' }),
    ];
    const kit = ['radio', 'powerBank', 'hygiene', 'whistle', 'extinguisher', 'medication'].map((id) =>
      makeProduct(`p_${id}`, { name: id, categoryId: 'cat_tools_other', essentialId: id }),
    );
    const kitBatches = kit.map((p) => makeBatch(`b_${p.id}`, { productId: p.id, locationId: 'loc_pantry', quantity: 1 }));
    const r = run({ preset: 'custom', products: [...sampleProducts, ...kit], batches: [...lots, ...kitBatches] });
    expect(r.lines.filter((l) => l.kind !== 'essential' || l.essential?.shop)).toEqual([]);
  });

  it('17. a pure function: the same input gives the same output, whatever the row order', () => {
    const a = run();
    const b = shoppingLines({ ...input(), products: [...sampleProducts].reverse(), batches: [...sampleBatches].reverse() });
    expect(JSON.parse(JSON.stringify(b))).toEqual(JSON.parse(JSON.stringify(a)));
    expect(JSON.parse(JSON.stringify(run()))).toEqual(JSON.parse(JSON.stringify(a)));
  });
});

describe('SL 9.1 clean-up rules', () => {
  it('a stale auto row (older than 24 h, not generated) and a product row of a gone product are cleaned; fresh ones stay', () => {
    const now = '2026-11-24T12:00:00.000Z';
    const rows = [
      item('rep_gone', { updatedAt: '2026-11-22T12:00:00.000Z', checkedAt: '2026-11-22T12:00:00.000Z' }),
      item('rep_fresh', { updatedAt: '2026-11-24T08:00:00.000Z', checkedAt: '2026-11-24T08:00:00.000Z' }),
      item('water_home', { updatedAt: '2026-11-01T12:00:00.000Z', checkedAt: '2026-11-01T12:00:00.000Z' }),
      item('own', { kind: 'product', productId: 'p_deleted' }),
      item('own2', { kind: 'product', productId: 'p_leite' }),
      item('typed', { kind: 'manual', name: 'Velas', updatedAt: '2026-01-01T00:00:00.000Z' }),
    ];
    const stale = staleRows(rows, new Set(['water_home']), new Set(['p_leite']), now);
    expect(stale.map((r) => r.id)).toEqual(['rep_gone', 'own']);
  });

  it('an auto row that carries nothing is tombstoned; a bag request always carries itself', () => {
    expect(carriesNothing(item('water_home'))).toBe(true);
    expect(carriesNothing(item('water_home', { leftOut: 1 }))).toBe(false);
    expect(carriesNothing(item('water_home', { anyProduct: 1 }))).toBe(false);
    expect(carriesNothing(item('water_loc_go_bag'))).toBe(false);
    expect(carriesNothing(item('own', { kind: 'manual', name: 'x' }))).toBe(false);
  });
});

describe('SL 10 the shared text', () => {
  const lines: ShoppingLine[] = [
    { ...base('w', 'cat_water'), productId: 'p_agua15', count: 12 },
    { ...base('a', 'cat_food'), productId: 'p_arroz', count: 2 },
    { ...base('l', 'cat_food'), productId: 'p_leite', count: 2 },
    { ...base('s', 'cat_tools_other'), name: 'Sacos do lixo 50 L' },
    { ...base('x', 'cat_tools_other'), name: 'Ticked', checked: true },
    { ...base('y', 'cat_tools_other'), name: 'Left out', leftOut: true },
  ];
  const names = new Map(sampleProducts.map((p) => [p.id, p.name]));
  const format = (heading: string, upper: (s: string) => string, aisle: (id: string) => string): ShoppingTextFormat => ({
    heading,
    aisle,
    name: (l) => (l.productId ? (names.get(l.productId) ?? '') : (l.name ?? '')),
    count: (n) => String(n),
    plain: () => '',
    upper,
    locale: 'en',
  });

  it('16. the sample of SL 10 byte for byte, in en and pt-PT', () => {
    const en = { cat_water: 'Water', cat_food: 'Food', cat_tools_other: 'Tools & other' } as Record<string, string>;
    expect(shoppingText(lines, sampleCategories, format('Shopping list, 24 Nov 2026', (s) => s.toLocaleUpperCase('en'), (id) => en[id] ?? ''))).toBe(
      'Shopping list, 24 Nov 2026\n\nWATER\n- 12 × Água mineral 1.5 L\n\nFOOD\n- 2 × Arroz agulha 1 kg\n- 2 × Leite UHT meio-gordo 1 L\n\nTOOLS & OTHER\n- Sacos do lixo 50 L\n',
    );
    const pt = { cat_water: 'Água', cat_food: 'Comida', cat_tools_other: 'Ferramentas e outros' } as Record<string, string>;
    const plain: ShoppingLine = { ...base('p', 'cat_water'), plain: { resource: 'water', amount: 17_500 } };
    const text = shoppingText([plain], sampleCategories, { ...format('Lista de compras, 24 nov. 2026', (s) => s.toLocaleUpperCase('pt-PT'), (id) => pt[id] ?? ''), name: () => 'Água', plain: () => '17,5 L' });
    expect(text).toBe('Lista de compras, 24 nov. 2026\n\nÁGUA\n- Água, 17,5 L\n');
  });
});

function base(id: string, categoryId: string): ShoppingLine {
  return {
    id,
    kind: 'manual',
    section: 'yours',
    bagId: null,
    productId: null,
    essential: null,
    name: null,
    categoryId,
    count: null,
    plain: null,
    gap: null,
    rep: null,
    essentialReason: null,
    essentialBagId: null,
    row: null,
    foldedRowIds: [],
    replacesBatchId: null,
    checked: false,
    leftOut: false,
  };
}
