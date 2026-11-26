// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard body against the canvas sample household (docs/architecture.md Appendix A,
// 24 Nov 2026): the numbers and sentences of the artboards Dashboard and Dashboard-PT, the limiting
// sub-line (also with dog food limiting), arithmetic lines without absent terms, the empty state
// (S1), "target met" (S2), "nothing expires" (S3), and the iOS / Material differences.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { essentialsStatus } from '../../../domain/essentials';
import { compareDue, dueInfo, expiringSummary, nextAfter } from '../../../domain/expiry';
import { computeReadiness, gapList } from '../../../domain/readiness';
import type { Batch, Household, Pet, Product } from '../../../domain/types';
import i18n, { initI18n, setLanguage } from '../../../i18n';
import {
  SAMPLE_TODAY,
  sampleBatches,
  sampleCategories,
  sampleHousehold,
  sampleLocations,
  samplePets,
  sampleProductsForTestPreset,
  sampleSettings,
} from '../../../../tests/fixtures/sample-household';
import { testPreset } from '../../../../tests/fixtures/preset-test';
import type { DueEntry, DueList } from '../../hooks/useReadiness';
import type { AppMode } from '../../theme/mode';
import { ADD_ROUTE, CHECKLIST_ROUTE, EXPIRING_ROUTE, NOT_COUNTED_ROUTE } from './destinations';
import { DashboardView, type DashboardData } from './DashboardView';

beforeAll(async () => {
  await initI18n('en');
  // The fixture preset's own line labels (the canvas says "Battery radio"; the real presets say "Radio").
  i18n.addResourceBundle(
    'en',
    'presets',
    { test: { radio: 'Battery radio', whistle: 'Whistle', firstAid: 'First-aid kit', painkiller: 'Painkiller', batteries: 'Batteries', torch: 'Torch', stoveGas: 'Stove gas', matches: 'Matches' } },
    true,
    true,
  );
  i18n.addResourceBundle(
    'pt-PT',
    'presets',
    { test: { radio: 'Rádio a pilhas', whistle: 'Apito', firstAid: 'Estojo', painkiller: 'Analgésico', batteries: 'Pilhas', torch: 'Lanterna', stoveGas: 'Gás', matches: 'Fósforos' } },
    true,
    true,
  );
});

afterEach(async () => {
  await setLanguage('en');
});

interface Variant {
  household?: Household;
  pets?: Pet[];
  products?: Product[];
  batches?: Batch[];
  settings?: Partial<typeof sampleSettings>;
}

/** The read models the page computes, from the fixture (and the fixture preset's 8 checklist lines). */
function build(v: Variant = {}): DashboardData {
  const household = v.household ?? sampleHousehold;
  const pets = v.pets ?? samplePets;
  const products = v.products ?? sampleProductsForTestPreset;
  const batches = v.batches ?? sampleBatches;
  const settings = { ...sampleSettings, ...v.settings };
  const readiness = computeReadiness({
    household,
    pets,
    settings,
    categories: sampleCategories,
    products,
    batches,
    today: SAMPLE_TODAY,
  });
  const essentials = essentialsStatus(testPreset.essentials, household, products, batches, readiness);
  const gaps = gapList({
    readiness,
    essentials,
    categories: sampleCategories,
    products,
    batches,
    today: SAMPLE_TODAY,
  });

  const productById = new Map(products.map((p) => [p.id, p]));
  const locationById = new Map(sampleLocations.map((l) => [l.id, l]));
  const entries: DueEntry[] = [];
  for (const batch of batches) {
    const product = productById.get(batch.productId);
    if (!product) continue;
    entries.push({
      info: dueInfo(batch, product, settings, SAMPLE_TODAY),
      batch,
      product,
      location: locationById.get(batch.locationId),
    });
  }
  entries.sort((a, b) => compareDue(a.info, b.info));
  const byBatch = new Map(entries.map((e) => [e.batch.id, e]));
  const infos = entries.map((e) => e.info);
  const due: DueList = {
    entries,
    summary: expiringSummary(infos),
    nextAfter: nextAfter(infos).flatMap((i) => byBatch.get(i.batchId) ?? []),
  };
  return {
    household,
    pets,
    settings,
    readiness,
    gaps,
    due,
    products,
    hasStock: batches.some((b) => b.quantity >= 1),
  };
}

function renderView(data: DashboardData, mode: AppMode = 'ios', extra: { onNavigate?: (p: string) => void; onStartChecklist?: () => void; checklist?: 'idle' | 'working' | 'failed' } = {}) {
  return render(
    <DashboardView
      data={data}
      mode={mode}
      essentialLabel={(key) => i18n.t(key as never, { ns: 'presets' })}
      onNavigate={extra.onNavigate ?? (() => undefined)}
      onStartChecklist={extra.onStartChecklist ?? (() => undefined)}
      checklist={extra.checklist ?? 'idle'}
    />,
  );
}

/**
 * The visible text of an element, one space between text nodes (as a reader sees separate lines),
 * with the non-breaking spaces of pt-PT number grouping read as plain spaces.
 */
function text(el: HTMLElement): string {
  const parts: string[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = (node.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ').trim();
    if (value !== '') parts.push(value);
  }
  return parts.join(' ').replace(/\s+/g, ' ');
}
const byId = (id: string) => screen.getByTestId(id);

describe('Dashboard, sample household, English (artboard Dashboard)', () => {
  it('shows the headline, the day cells and the limiting sub-line', () => {
    renderView(build());
    expect(text(byId('dashboard-household'))).toBe('2 adults, 1 child, 1 dog · 7-day target');
    expect(text(byId('headline'))).toBe('Covered for 5 days');
    expect(screen.getByText('of your 7-day target')).toBeInTheDocument();
    const cells = byId('day-cells');
    expect(cells).toHaveAttribute('aria-label', '5 of 7 days covered');
    expect(cells).toHaveAttribute('data-filled', '5');
    expect(cells.children).toHaveLength(7);
    expect(text(byId('limiting'))).toBe('Water runs out first. Food would last 6 days.');
  });

  it('water: 5.2 days, 52.5 L of 70 L, 17.5 L short, and its arithmetic', () => {
    renderView(build());
    const water = byId('cover-water');
    expect(text(water)).toContain('Water');
    expect(text(water)).toContain('5.2 days');
    expect(text(water)).toContain('52.5 L of 70 L');
    expect(text(water)).toContain('17.5 L short');
    expect(text(byId('arith-water'))).toBe('3 people × 3 L + 1 dog × 1 L = 10 L a day');
    const meter = within(water).getByRole('img', { name: '52.5 of 70 litres' });
    expect(meter).toHaveAttribute('data-percent', '75');
  });

  it('food: 6.0 days, 32,480 of 37,800 kcal, 5,320 kcal short, and its arithmetic', () => {
    renderView(build());
    const food = byId('cover-food');
    expect(text(food)).toContain('6.0 days');
    expect(text(food)).toContain('32,480 of 37,800 kcal');
    expect(text(food)).toContain('5,320 kcal short');
    expect(text(byId('arith-food'))).toBe('2 adults × 2,000 + 1 child × 1,400 = 5,400 kcal a day');
    expect(within(food).getByRole('img', { name: '32,480 of 37,800 kilocalories' })).toHaveAttribute('data-percent', '86');
  });

  it('the Water and Food cards carry a decorative 56 px photograph; the pet food row none', () => {
    renderView(build());
    for (const [id, photo] of [
      ['cover-water', 'bottledWater'],
      ['cover-food', 'cans'],
    ] as const) {
      const img = byId(id).querySelector('img[data-photo]');
      expect(img).toHaveAttribute('data-photo', photo);
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('width', '56');
    }
    expect(byId('cover-petfood-dog').querySelector('img[data-photo]')).toBeNull();
  });

  it('dog food: 12 days, 3 kg at 250 g a day, one row per pet type', () => {
    renderView(build());
    const dog = byId('cover-petfood-dog');
    expect(text(dog)).toContain('Dog food');
    expect(text(dog)).toContain('3 kg at 250 g a day');
    expect(text(dog)).toContain('12 days');
    expect(screen.getAllByTestId(/^cover-petfood-/)).toHaveLength(1);
  });

  it('one pet-food row for each pet type', () => {
    const pets: Pet[] = [
      ...samplePets,
      { ...samplePets[0]!, id: 'pet_cat', type: 'cat', foodGPerDay: 80, waterMlPerDay: 200, sortOrder: 1 },
      { ...samplePets[0]!, id: 'pet_dog2', type: 'dog', sortOrder: 2 },
    ];
    renderView(build({ pets }));
    expect(screen.getAllByTestId(/^cover-petfood-/).map((e) => e.dataset['testid'])).toEqual([
      'cover-petfood-dog',
      'cover-petfood-cat',
    ]);
    expect(text(byId('dashboard-household'))).toBe('2 adults, 1 child, 2 dogs, 1 cat · 7-day target');
  });

  it('"To reach 7 days": the four gaps, in order, with the 4 gaps count', () => {
    renderView(build());
    expect(text(screen.getByRole('heading', { name: /To reach 7 days/ }))).toBe('To reach 7 days 4 gaps');
    const rows = within(byId('gaps')).getAllByRole('link');
    expect(rows.map((r) => r.dataset['testid'])).toEqual([
      'gap-water',
      'gap-food',
      'gap-essentials',
      'gap-notCounted',
    ]);
    expect(text(rows[0]!)).toBe('Add 17.5 L of water For example 12 bottles of 1.5 L');
    expect(text(rows[1]!)).toBe('Add 5,320 kcal of food About one more day for your household');
    expect(text(rows[2]!)).toBe('2 essentials missing Battery radio: 0 of 1 · Whistle: 0 of 1 6 of 8');
    expect(text(rows[3]!)).toBe('2 food items not counted No kcal yet: Barras de cereais, Mel 500 g');
  });

  it('"Expiring soon": the 3 most urgent unsnoozed batches and See all 8', () => {
    renderView(build());
    const rows = screen.getAllByTestId('expiring-row');
    expect(rows.map(text)).toEqual([
      'Expired Paracetamol 500 mg 24 days ago · Bathroom',
      '4 days Leite UHT meio-gordo 1 L 2 cartons · Pantry',
      '6 days Bolachas Maria 200 g 1 pack · Pantry',
    ]);
    expect(text(byId('expiring-see-all'))).toBe('See all 8');
  });

  it('a snoozed batch is not listed', () => {
    const batches = sampleBatches.map((b) =>
      b.id === 'b_paracetamol' ? { ...b, snoozedUntil: '2026-12-01' } : b,
    );
    renderView(build({ batches }));
    const names = screen.getAllByTestId('expiring-row').map(text);
    expect(names[0]).toContain('Leite');
    expect(text(byId('expiring-see-all'))).toBe('See all 7');
  });

  it('has an empty, hidden in-app reminder area when nothing is due', () => {
    renderView(build());
    const area = document.querySelector('[data-testid="dashboard-reminders"]');
    expect(area).not.toBeNull();
    expect(area?.children).toHaveLength(0);
  });

  it('lists the due in-app reminders above Expiring soon, three at most (§10.3.7)', () => {
    const reminders = [
      { key: 'kit:2026-11-24', kind: 'kitReview', name: null, more: 0, daysLeft: 0, route: '/kit-review' },
      { key: 'exp:2026-11-28:7', kind: 'expiry', name: 'Leite UHT meio-gordo 1 L', more: 0, daysLeft: 4, route: EXPIRING_ROUTE },
      { key: 'exp:2026-10-31:7', kind: 'expiry', name: 'Paracetamol 500 mg', more: 1, daysLeft: -24, route: EXPIRING_ROUTE },
      { key: 'refill:2026-12-12:30', kind: 'refill', name: 'Jerrican 10 L', more: 0, daysLeft: 18, route: EXPIRING_ROUTE },
    ] as const;
    const onNavigate = vi.fn();
    const onDismissReminder = vi.fn();
    render(
      <DashboardView
        data={{ ...build(), reminders: [...reminders] }}
        mode="ios"
        essentialLabel={(k) => k}
        onNavigate={onNavigate}
        onStartChecklist={() => undefined}
        checklist="idle"
        onDismissReminder={onDismissReminder}
      />,
    );
    const area = byId('dashboard-reminders');
    expect(area).toBeVisible();
    const rows = within(area).getAllByTestId('reminder-row').map(text);
    expect(rows).toEqual([
      'Time for your kit review About 10 minutes',
      'Leite UHT meio-gordo 1 L Expires in 4 days',
      'Paracetamol 500 mg and 1 more Expired 24 days ago',
    ]);
    expect(text(byId('reminders-more'))).toBe('1 more reminder');
    // Reminders come before Expiring soon.
    expect(area.compareDocumentPosition(byId('expiring')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(area).getAllByRole('link')[0]!);
    expect(onNavigate).toHaveBeenCalledWith('/kit-review');
    fireEvent.click(within(area).getByRole('button', { name: 'Dismiss reminder: Leite UHT meio-gordo 1 L' }));
    expect(onDismissReminder).toHaveBeenCalledWith('exp:2026-11-28:7');
  });
});

describe('Dashboard, sample household, pt-PT (artboard Dashboard-PT)', () => {
  it('shows the Portuguese sentences and number formats', async () => {
    await setLanguage('pt-PT');
    renderView(build());
    expect(text(byId('dashboard-household'))).toBe('2 adultos, 1 criança, 1 cão · objetivo de 7 dias');
    expect(text(byId('headline'))).toBe('Coberto para 5 dias');
    expect(screen.getByText('do seu objetivo de 7 dias')).toBeInTheDocument();
    expect(byId('day-cells')).toHaveAttribute('aria-label', '5 de 7 dias cobertos');
    expect(text(byId('limiting'))).toBe('A água acaba primeiro. A comida daria para 6 dias.');

    const water = byId('cover-water');
    expect(text(water)).toContain('Água');
    expect(text(water)).toContain('5,2 dias');
    expect(text(water)).toContain('52,5 L de 70 L');
    expect(text(water)).toContain('faltam 17,5 L');
    expect(text(byId('arith-water'))).toBe('3 pessoas × 3 L + 1 cão × 1 L = 10 L por dia');
    expect(within(water).getByRole('img', { name: '52,5 de 70 litros' })).toBeInTheDocument();

    const food = byId('cover-food');
    expect(text(food)).toContain('Comida');
    expect(text(food)).toContain('6,0 dias');
    expect(text(food)).toContain('32 480 de 37 800 kcal');
    expect(text(food)).toContain('faltam 5 320 kcal');
    expect(text(byId('arith-food'))).toBe('2 adultos × 2 000 + 1 criança × 1 400 = 5 400 kcal por dia');
    expect(within(food).getByRole('img', { name: /quilocalorias$/ }).getAttribute('aria-label')?.replace(/\u00a0/g, ' ')).toBe('32 480 de 37 800 quilocalorias');

    const dog = byId('cover-petfood-dog');
    expect(text(dog)).toContain('Ração para cão');
    expect(text(dog)).toContain('3 kg a 250 g por dia');
    expect(text(dog)).toContain('12 dias');
  });

  it('gaps and expiring rows in Portuguese', async () => {
    await setLanguage('pt-PT');
    renderView(build());
    expect(text(screen.getByRole('heading', { name: /Para chegar aos 7 dias/ }))).toBe(
      'Para chegar aos 7 dias 4 em falta',
    );
    const rows = within(byId('gaps')).getAllByRole('link');
    expect(text(rows[0]!)).toBe('Juntar 17,5 L de água Por exemplo, 12 garrafas de 1,5 L');
    expect(text(rows[1]!)).toBe('Juntar 5 320 kcal de comida Cerca de mais um dia para o seu agregado');
    expect(text(rows[2]!)).toBe('Faltam 2 essenciais Rádio a pilhas: 0 de 1 · Apito: 0 de 1 6 de 8');
    expect(text(rows[3]!)).toBe('2 alimentos não contados Sem kcal: Barras de cereais, Mel 500 g');
    const expiring = screen.getAllByTestId('expiring-row').map(text);
    expect(expiring[0]).toBe('Expirado Paracetamol 500 mg há 24 dias · Casa de banho');
    expect(expiring[1]).toBe('4 dias Leite UHT meio-gordo 1 L 2 pacotes · Despensa');
    expect(text(byId('expiring-see-all'))).toBe('Ver os 8');
  });
});

describe('the limiting sub-line (§8.3, owner decision Q2)', () => {
  const heavyDog: Pet[] = [{ ...samplePets[0]!, foodGPerDay: 800 }]; // 3,000 g / 800 = 3.7 days

  it('names dog food when it runs out first, with nothing after it', async () => {
    renderView(build({ pets: heavyDog }));
    expect(text(byId('limiting'))).toBe('Dog food runs out first.');
    expect(text(byId('headline'))).toBe('Covered for 3 days');
    expect(byId('day-cells')).toHaveAttribute('data-filled', '3');
    await setLanguage('pt-PT');
    expect(text(byId('limiting'))).toBe('A comida do cão acaba primeiro.');
  });

  it('names food when food runs out first, and what water would last', () => {
    // 40 more bottles of water: water 10.0+ days, food 6.0 days.
    const batches = sampleBatches.map((b) => (b.id === 'b_agua15_garage' ? { ...b, quantity: 60 } : b));
    renderView(build({ batches }));
    expect(text(byId('limiting'))).toBe('Food runs out first. Water would last 12 days.');
  });
});

describe('ties name every resource in the order water, food, pet food (§8.3)', () => {
  const withLimiting = (limiting: DashboardData['readiness']['limiting']) => {
    const data = build();
    return { ...data, readiness: { ...data.readiness, limiting } };
  };

  it('water and food', async () => {
    renderView(withLimiting(['water', 'food']));
    expect(text(byId('limiting'))).toBe('Water and food run out first.');
    await setLanguage('pt-PT');
    expect(text(byId('limiting'))).toBe('A água e a comida acabam primeiro.');
  });

  it('water, food and dog food', () => {
    renderView(withLimiting(['water', 'food', { petFood: 'dog' }]));
    expect(text(byId('limiting'))).toBe('Water, food and dog food run out first.');
  });

  it('no sub-line when there is no cover to compare', () => {
    renderView(withLimiting([]));
    expect(screen.queryByTestId('limiting')).toBeNull();
  });
});

describe('arithmetic lines leave out absent terms (§8.1)', () => {
  it('no pets: no pet term; no children: no child term', () => {
    renderView(build({ household: { ...sampleHousehold, children: 0 }, pets: [] }));
    expect(text(byId('arith-water'))).toBe('2 people × 3 L = 6 L a day');
    expect(text(byId('arith-food'))).toBe('2 adults × 2,000 = 4,000 kcal a day');
    expect(screen.queryAllByTestId(/^cover-petfood-/)).toHaveLength(0);
    expect(text(byId('dashboard-household'))).toBe('2 adults · 7-day target');
  });

  it('a pet with no daily water adds no water term but still eats', () => {
    renderView(build({ pets: [{ ...samplePets[0]!, waterMlPerDay: 0 }] }));
    expect(text(byId('arith-water'))).toBe('3 people × 3 L = 9 L a day');
    expect(text(byId('cover-petfood-dog'))).toContain('Dog food');
  });
});

describe('S2: target met, nothing missing', () => {
  it('replaces the gap card with "Your 7-day target is met"', () => {
    const batches = sampleBatches
      .filter((b) => b.productId !== 'p_mel' && b.productId !== 'p_barras')
      .map((b) => (b.id === 'b_agua15_garage' ? { ...b, quantity: 60 } : b.id === 'b_atum' ? { ...b, quantity: 100 } : b));
    const data = build({ batches });
    // Everything on the fixture checklist is present: no essentials are missing either.
    const met = { ...data, gaps: data.gaps.filter((g) => g.kind !== 'essentials') };
    renderView(met);
    expect(text(byId('gap-met'))).toBe('Your 7-day target is met');
    expect(screen.queryByTestId('gaps')).toBeNull();
    expect(text(byId('cover-water'))).toContain('Target met');
  });
});

describe('S3: nothing expires in the next 90 days', () => {
  it('says so instead of listing rows', () => {
    const batches = sampleBatches.filter(
      (b) => b.filledOn === null && (b.expiryDate === null || b.expiryDate > '2027-03-01'),
    );
    renderView(build({ batches }));
    expect(text(byId('expiring-empty'))).toBe('Nothing expires in the next 90 days');
    expect(screen.queryAllByTestId('expiring-row')).toHaveLength(0);
  });
});

describe('S1: nothing added yet', () => {
  const empty = () => build({ batches: [] });

  it('shows 0 of 7 days, the calculated targets and the three ways to start', () => {
    renderView(empty());
    expect(text(byId('headline'))).toBe('Nothing added yet');
    expect(screen.getByText('0 of 7 days covered')).toBeInTheDocument();
    expect(byId('day-cells')).toHaveAttribute('data-filled', '0');
    const targets = byId('empty-targets');
    expect(text(targets)).toContain('Water 0 of 70 L');
    expect(text(targets)).toContain('Food 0 of 37,800 kcal');
    expect(text(byId('empty-scan'))).toBe('Scan your first item');
    expect(text(byId('empty-checklist'))).toBe('Start from the recommended checklist');
    expect(text(byId('empty-add'))).toBe('Or add an item by hand');
    expect(screen.queryByTestId('coverage')).toBeNull();
    // §13.3, §13.6: the slot shows the `water` photograph.
    const art = byId('empty-readiness').querySelector('img.mp-slot--empty');
    expect(art?.getAttribute('src')).toMatch(/water-320.*\.webp/);
    expect(art).toHaveAttribute('data-photo', 'water');
  });

  it('the checklist button runs the handler and is disabled while it works', () => {
    const onStart = vi.fn();
    const { rerender } = renderView(empty(), 'ios', { onStartChecklist: onStart });
    fireEvent.click(byId('empty-checklist'));
    expect(onStart).toHaveBeenCalledTimes(1);
    rerender(
      <DashboardView
        data={empty()}
        mode="ios"
        essentialLabel={(k) => k}
        onNavigate={() => undefined}
        onStartChecklist={onStart}
        checklist="working"
      />,
    );
    expect(byId('empty-checklist')).toBeDisabled();
  });

  it('shows a save error after a failed attempt', () => {
    renderView(empty(), 'ios', { checklist: 'failed' });
    expect(byId('empty-error')).toHaveTextContent('Could not save. Free some space and try again.');
  });

  it('in Portuguese', async () => {
    await setLanguage('pt-PT');
    renderView(empty());
    expect(text(byId('headline'))).toBe('Ainda não adicionou nada');
    expect(screen.getByText('0 de 7 dias cobertos')).toBeInTheDocument();
    expect(text(byId('empty-checklist'))).toBe('Começar pela lista recomendada');
    expect(text(byId('empty-targets'))).toContain('Água 0 de 70 L');
  });
});

describe('navigation', () => {
  it('gap rows: water and food go to the add flow, essentials to the checklist, not counted to the filtered inventory', () => {
    const onNavigate = vi.fn();
    renderView(build(), 'ios', { onNavigate });
    for (const id of ['gap-water', 'gap-food', 'gap-essentials', 'gap-notCounted']) {
      fireEvent.click(byId(id));
    }
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual([
      ADD_ROUTE,
      ADD_ROUTE,
      CHECKLIST_ROUTE,
      NOT_COUNTED_ROUTE,
    ]);
  });

  it('Expiring soon rows and See all go to the Expiring list', () => {
    const onNavigate = vi.fn();
    renderView(build(), 'ios', { onNavigate });
    fireEvent.click(screen.getAllByTestId('expiring-row')[0]!);
    fireEvent.click(byId('expiring-see-all'));
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual([EXPIRING_ROUTE, EXPIRING_ROUTE]);
  });

  it('the empty-state buttons scan or add by hand', () => {
    const onNavigate = vi.fn();
    renderView(build({ batches: [] }), 'ios', { onNavigate });
    fireEvent.click(byId('empty-scan'));
    fireEvent.click(byId('empty-add'));
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual(['/tabs/scan', ADD_ROUTE]);
  });
});

describe('iOS and Material structure', () => {
  it('iOS has the Scan and Add buttons, the gap count and chevrons', () => {
    renderView(build(), 'ios');
    expect(byId('action-scan')).toBeInTheDocument();
    expect(byId('action-add')).toBeInTheDocument();
    expect(byId('gap-count')).toBeInTheDocument();
    expect(byId('gap-water').querySelector('.mp-ch')).not.toBeNull();
  });

  it('Material has the FAB (outside the view) instead: no action buttons, no count, no chevrons', () => {
    renderView(build(), 'md');
    expect(screen.queryByTestId('action-scan')).toBeNull();
    expect(screen.queryByTestId('action-add')).toBeNull();
    expect(screen.queryByTestId('gap-count')).toBeNull();
    expect(byId('gap-water').querySelector('.mp-ch')).toBeNull();
  });
});
