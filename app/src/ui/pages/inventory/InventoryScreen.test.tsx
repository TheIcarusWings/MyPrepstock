// SPDX-License-Identifier: GPL-3.0-only
// The Inventory screen over fake-indexeddb with the canvas sample household (Appendix A, 24 Nov
// 2026): header counts, group sums, search, filters, sort, S4, S5 and virtualisation (T9).
import { IonApp } from '@ionic/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeBatch, makeProduct } from '../../../../tests/fixtures/sample-household';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import InventoryScreen from './InventoryScreen';

let h: Harness;
let services: FakeServices;

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(async () => {
  setAppMode('ios');
  h = await setupData();
  services = createFakeServices(h.clock);
});

afterEach(async () => {
  await setLanguage('en');
});

async function renderScreen(url = '/tabs/inventory') {
  const view = render(
    <IonApp>
      <MemoryRouter initialEntries={[url]}>
        <ServicesProvider services={services}>
          <InventoryScreen />
        </ServicesProvider>
      </MemoryRouter>
    </IonApp>,
  );
  await screen.findByTestId('page-inventory');
  return view;
}

const rows = () => screen.queryAllByTestId('inventory-row');
const rowNames = () => rows().map((r) => r.querySelector('.mp-inv-t')!.textContent);
const search = () => screen.getByTestId('inventory-search') as HTMLInputElement;
const type = (text: string) => fireEvent.change(search(), { target: { value: text } });
const row = (name: string) => rows().find((r) => r.querySelector('.mp-inv-t')!.textContent === name)!;
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h2) => h2.textContent);

async function openSheet() {
  fireEvent.click(screen.getByTestId('filter-button'));
  return screen.findByTestId('filter-done');
}

describe('with the sample household', () => {
  beforeEach(async () => {
    await loadSample();
  });

  it('shows the header counts and the group sums', async () => {
    await renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('inventory-counts')).toHaveTextContent(
        '20 products · 25 batches · 4 locations',
      ),
    );
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(headings()).toEqual([
      'Water4 products · 52.5 L',
      'Food9 products · 32,480 kcal',
      'Medicine & first aid2 products',
      'Light & power2 products',
      'Fuel & cooking2 products',
      'Pets1 product',
    ]);
  });

  it('shows the row detail and the expiry badge of section 8.4', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));

    const jerrican = row('Jerrican 10 L (self-filled)');
    expect(jerrican.querySelector('.mp-inv-dt')).toHaveTextContent('2 containers · 20 L · Garage');
    expect(within(jerrican).getByTestId('expiry-badge')).toHaveTextContent('Refill in 18 days');

    expect(row('Água mineral 1.5 L').querySelector('.mp-inv-dt')).toHaveTextContent(
      '18 bottles · 27 L · 2 dates · first Mar 2027',
    );
    expect(within(row('Água mineral 1.5 L')).getByTestId('expiry-badge')).toHaveTextContent('Mar 2027');
    expect(row('Leite UHT meio-gordo 1 L').querySelector('.mp-inv-dt')).toHaveTextContent(
      /^6 cartons · 2 dates · first .*2026 · Pantry$/,
    );
    expect(within(row('Leite UHT meio-gordo 1 L')).getByTestId('expiry-badge')).toHaveTextContent('4 days');
    expect(within(row('Paracetamol 500 mg')).getByTestId('expiry-badge')).toHaveTextContent('Expired');
    expect(within(row('Mel 500 g')).getByTestId('expiry-badge')).toHaveTextContent('No expiry');

    const barras = row('Barras de cereais');
    expect(within(barras).getByText('To complete')).toBeInTheDocument();
    expect(within(row('Esparguete 500 g')).queryByText('To complete')).toBeNull();
    // A row opens the item page.
    expect(barras).toHaveAttribute('href', '/tabs/inventory/p_barras');
  });

  it('search is accent-insensitive ("agua" finds "Água")', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    type('agua');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(rowNames()).toEqual(['Água mineral 1.5 L', 'Água 0.5 L', 'Água 5 L (garrafão)']);
    type('5601045300150');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rowNames()).toEqual(['Água mineral 1.5 L']);
    fireEvent.click(screen.getByTestId('inventory-search-clear'));
    await waitFor(() => expect(rows()).toHaveLength(20));
  });

  it('category chips narrow the list', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    fireEvent.click(screen.getByTestId('chip-cat_water'));
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(screen.getByTestId('chip-cat_water')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('chip-all')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('chip-all'));
    await waitFor(() => expect(rows()).toHaveLength(20));
  });

  it('the Filter sheet: location, "To complete only" and the count on the button', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(screen.queryByTestId('filter-count')).toBeNull();

    await openSheet();
    fireEvent.click(screen.getByTestId('filter-location-loc_go_bag'));
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.getByTestId('filter-count')).toHaveTextContent('1');

    fireEvent.click(screen.getByTestId('filter-to-complete'));
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(screen.getByTestId('filter-count')).toHaveTextContent('2');
    expect(screen.getByTestId('filter-button')).toHaveAccessibleName('Filter and sort, 2 filters active');

    fireEvent.click(screen.getByTestId('filter-location-all'));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rowNames().sort()).toEqual(['Barras de cereais', 'Mel 500 g']);
    expect(screen.getByTestId('filter-count')).toHaveTextContent('1');
  });

  it('sorts by name, earliest expiry and recently added', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    fireEvent.click(screen.getByTestId('chip-cat_food'));
    await waitFor(() => expect(rows()).toHaveLength(9));
    expect(rowNames()[0]).toBe('Leite UHT meio-gordo 1 L'); // default: earliest expiry
    expect(rowNames().at(-1)).toBe('Mel 500 g');

    await openSheet();
    fireEvent.click(screen.getByTestId('filter-sort-name'));
    await waitFor(() => expect(rowNames()[0]).toBe('Arroz agulha 1 kg'));
    expect(rowNames().at(-1)).toBe('Pêssego em calda 820 g');
    expect(screen.queryByTestId('filter-count')).toBeNull(); // sorting is not a filter

    fireEvent.click(screen.getByTestId('filter-sort-added'));
    await waitFor(() => expect(screen.getByTestId('filter-sort-added')).toHaveAttribute('aria-checked', 'true'));
    expect(rows()).toHaveLength(9);
  });

  describe('category photo tiles in the group headers', () => {
    const tiles = () => document.querySelectorAll('.mp-inv-sec img[data-photo]');
    const headings = () => screen.getAllByRole('heading', { level: 2 });

    it('shows one 56 px photograph per group, decorative, with the header still an h2', async () => {
      await renderScreen();
      await waitFor(() => expect(rows()).toHaveLength(20));
      const found = [...tiles()];
      expect(found.map((img) => img.getAttribute('data-photo'))).toEqual([
        'bottledWater',
        'cans',
        'firstAidKit',
        'headlamp',
        'stove',
        'petFood',
      ]);
      for (const img of found) {
        expect(img).toHaveAttribute('alt', '');
        expect(img).toHaveAttribute('aria-hidden', 'true');
        expect(img).toHaveAttribute('width', '56');
      }
      expect(headings()).toHaveLength(6);
      expect(headings()[0]).toHaveTextContent('Water');
      // Rows never carry a photograph.
      expect(document.querySelectorAll('.mp-inv-row img[data-photo]')).toHaveLength(0);
    });

    it('hides the tiles while searching, but the headers stay', async () => {
      await renderScreen();
      await waitFor(() => expect(rows()).toHaveLength(20));
      type('agua');
      await waitFor(() => expect(rows()).toHaveLength(3));
      expect(tiles()).toHaveLength(0);
      expect(headings()).toHaveLength(1);
      fireEvent.click(screen.getByTestId('inventory-search-clear'));
      await waitFor(() => expect(tiles()).toHaveLength(6));
    });

    it('hides the tiles when sorted by date added, and when one category is selected', async () => {
      await renderScreen();
      await waitFor(() => expect(rows()).toHaveLength(20));
      await openSheet();
      fireEvent.click(screen.getByTestId('filter-sort-added'));
      await waitFor(() => expect(tiles()).toHaveLength(0));
      expect(headings()).toHaveLength(6);
      fireEvent.click(screen.getByTestId('filter-sort-expiry'));
      await waitFor(() => expect(tiles()).toHaveLength(6));
      fireEvent.click(screen.getByTestId('chip-cat_water'));
      await waitFor(() => expect(rows()).toHaveLength(4));
      expect(tiles()).toHaveLength(0);
    });
  });

  it('S5: no results names the search and the filter, finds the missing essential, and clears', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    await openSheet();
    fireEvent.click(screen.getByTestId('filter-location-loc_go_bag'));
    fireEvent.click(screen.getByTestId('filter-done'));
    type('radio');
    const none = await screen.findByTestId('inventory-no-results');
    expect(none).toHaveTextContent('No items match "radio"');
    expect(none).toHaveTextContent('Filtered to Go bag.');
    await waitFor(() =>
      expect(screen.getByTestId('inventory-no-results')).toHaveTextContent(
        'It is on your essentials checklist as missing.',
      ),
    );
    expect(rows()).toHaveLength(0);

    type('zzzz');
    await waitFor(() =>
      expect(screen.getByTestId('inventory-no-results')).not.toHaveTextContent('essentials checklist'),
    );
    fireEvent.click(screen.getByTestId('clear-filters'));
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(search().value).toBe('');
    expect(screen.queryByTestId('filter-count')).toBeNull();
  });

  it('renders in pt-PT, and "agua" still finds "Água"', async () => {
    await setLanguage('pt-PT');
    await renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('inventory-counts')).toHaveTextContent('20 produtos · 25 lotes · 4 locais'),
    );
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(headings()[0]).toBe('Água4 produtos · 52,5 L');
    expect(headings()[1]!.replace(/\s/g, ' ')).toBe('Alimentos9 produtos · 32 480 kcal');
    expect(within(row('Jerrican 10 L (enchido em casa)')).getByTestId('expiry-badge')).toHaveTextContent(
      'Reencher em 18 dias',
    );
    type('agua');
    await waitFor(() => expect(rows()).toHaveLength(3));
  });

  it('is not virtualised for a short list', async () => {
    await renderScreen();
    await waitFor(() => expect(rows()).toHaveLength(20));
    expect(screen.getByTestId('inventory-list')).toHaveAttribute('data-virtual', 'false');
  });
});

describe('S4: no products', () => {
  it('shows the empty state with the two entry points and no search', async () => {
    await renderScreen();
    expect(await screen.findByTestId('inventory-empty')).toHaveTextContent('No items yet');
    expect(screen.getByTestId('empty-scan')).toHaveTextContent('Scan barcode');
    expect(screen.getByTestId('empty-add')).toHaveTextContent('Add manually');
    expect(screen.queryByTestId('inventory-search')).toBeNull();
    expect(rows()).toHaveLength(0);
  });
});

describe('links from the Dashboard', () => {
  beforeEach(async () => {
    await loadSample();
  });

  it('?filter=notCounted turns on "To complete only"', async () => {
    await renderScreen('/tabs/inventory?filter=notCounted');
    await waitFor(() => expect(rowNames().sort()).toEqual(['Barras de cereais', 'Mel 500 g']));
    expect(screen.getByTestId('filter-count')).toHaveTextContent('1');
  });

  it('?view=checklist shows the checklist items only', async () => {
    await renderScreen('/tabs/inventory?view=checklist');
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(rowNames()).toContain('Kit de primeiros socorros');
    expect(screen.getByTestId('filter-count')).toHaveTextContent('1');
  });
});

describe('links from the Kit review', () => {
  beforeEach(async () => {
    await loadSample();
  });

  it('?location= shows one place and counts it as a filter', async () => {
    await renderScreen('/tabs/inventory?location=loc_bathroom');
    await waitFor(() => expect(rowNames()).toEqual(['Paracetamol 500 mg']));
    expect(screen.getByTestId('filter-count')).toHaveTextContent('1');
  });

  it('?category= shows one category', async () => {
    await renderScreen('/tabs/inventory?category=cat_light_power');
    await waitFor(() => expect(rowNames().sort()).toEqual(['Lanterna', 'Pilhas AA']));
  });
});

describe('long names (two lines)', () => {
  const original = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = original;
    delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
  });

  it('a row reports its real height and the rows below move down', async () => {
    await loadSample();
    // jsdom has no layout: a two-line row is 84 px tall, every other item keeps its estimate.
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        if (!this.classList.contains('mp-inv-slot')) return 0;
        if (this.classList.contains('mp-inv-slot--header')) return 44;
        return this.textContent?.includes('Jerrican') ? 84 : 60;
      },
    });
    globalThis.ResizeObserver = class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe(target: Element) {
        this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;

    await renderScreen();
    await waitFor(() => expect(row('Jerrican 10 L (self-filled)')).toBeTruthy());
    const slot = (el: HTMLElement) => el.closest<HTMLElement>('.mp-inv-slot')!;
    const jerrican = slot(row('Jerrican 10 L (self-filled)'));
    const next = jerrican.nextElementSibling as HTMLElement;
    await waitFor(() =>
      expect(parseInt(next.style.top, 10) - parseInt(jerrican.style.top, 10)).toBe(84),
    );
  });
});

describe('virtualisation (150 batches)', () => {
  it('renders only the rows in view above 100 rows', async () => {
    await loadSample();
    const products = Array.from({ length: 150 }, (_, i) =>
      makeProduct(`p_big_${String(i).padStart(3, '0')}`, {
        name: `Item ${String(i).padStart(3, '0')}`,
        categoryId: 'cat_food',
        kcalPerUnit: 100,
      }),
    );
    const batches = products.map((p) =>
      makeBatch(`b_${p.id}`, { productId: p.id, locationId: 'loc_pantry', quantity: 1 }),
    );
    await h.db.products.bulkAdd(products);
    await h.db.batches.bulkAdd(batches);

    await renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('inventory-counts')).toHaveTextContent('170 products · 175 batches'),
    );
    await waitFor(() => expect(screen.getByTestId('inventory-list')).toHaveAttribute('data-virtual', 'true'));
    const shown = rows().length;
    expect(shown).toBeGreaterThan(5);
    expect(shown).toBeLessThan(60);
    // The list keeps its full height, so the scroll bar is right.
    expect(parseInt(screen.getByTestId('inventory-list').style.height, 10)).toBeGreaterThan(170 * 60);

    // Searching narrows the windowed list the same way.
    type('Item 149');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByTestId('inventory-list')).toHaveAttribute('data-virtual', 'false');
  });
});
