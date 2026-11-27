// SPDX-License-Identifier: GPL-3.0-only
// The essentials picker, the link sheet and the add flow started from a line (docs/design/
// add-essentials.md E 5 to E 8, E 14 "Component") on the go-bag fixture (Portugal, Appendix B):
// 4 of 14 home lines met, the Go bag's kit 3 of 11.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { replaceAll } from '../../../data/dump';
import { productsRepository } from '../../../data/repositories';
import type { Batch, Product } from '../../../domain/types';
import { initI18n, setLanguage } from '../../../i18n';
import { getPreset } from '../../../presets';
import { createFakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { makeBatch, makeProduct } from '../../../../tests/fixtures/sample-household';
import { sampleBagExportData } from '../../../../tests/fixtures/sample-household-bag';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { AddFlow, type AddEntry } from '../add/AddFlow';
import { EssentialsScreen } from './EssentialsScreen';

let h: Harness;
const onNavigate = vi.fn();
const onScope = vi.fn();
const onNoLines = vi.fn();
const PT = getPreset('pt');

beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});

beforeEach(async () => {
  h = await setupData();
  onNavigate.mockReset();
  onScope.mockReset();
  onNoLines.mockReset();
});

afterEach(async () => {
  cleanup();
  await setLanguage('en');
});

async function load(extra: { products?: Product[]; batches?: Batch[] } = {}) {
  const data = sampleBagExportData();
  data.products.push(...(extra.products ?? []));
  data.batches.push(...(extra.batches ?? []));
  await replaceAll(data);
}

function services() {
  return createFakeServices(h.clock, { platform: { online: true } });
}

function picker(bagId: string | null = null) {
  return render(
    <ServicesProvider services={services()}>
      <EssentialsScreen
        bagId={bagId}
        onNavigate={onNavigate}
        onScope={onScope}
        onNoLines={onNoLines}
      />
    </ServicesProvider>,
  );
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const line = (id: string) => screen.findByTestId(`es-line-${id}`);

describe('picker, At home (artboard 80)', () => {
  it('shows the head, the three states, the groups in order and "Have already"', async () => {
    await load();
    picker();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Add essentials' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(text(screen.getByTestId('essentials-count'))).toBe('4 of 14 done10 still to add'),
    );
    expect(screen.getByTestId('essentials-count')).toHaveAttribute('role', 'status');
    // missing
    const radio = await line('radio');
    expect(radio.dataset['state']).toBe('missing');
    expect(text(radio)).toContain('Missing');
    expect(text(await line('clothes'))).toContain('Missing · one for each person');
    // done, under "Have already", with what counts
    const have = screen.getByTestId('es-have');
    expect(
      within(screen.getByTestId('es-group-have')).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('Have already');
    const torch = within(have).getByTestId('es-line-torch');
    expect(torch.dataset['state']).toBe('done');
    expect(text(torch)).toContain('Lanterna · 1 torch · Go bag');
    expect(text(torch)).toMatch(/Done$/);
    // groups, missing first, water and food last and leading to Scan
    const headings = screen.getAllByRole('heading', { level: 2 }).map((el) => text(el));
    expect(headings.slice(0, 5)).toEqual([
      'Light, power and radio',
      'Documents and money',
      'Clothing and hygiene',
      'Tools and safety',
      'Water and foodCounted from your stock',
    ]);
    const water = await line('water');
    expect(water.tagName).toBe('A');
    expect(text(water)).toMatch(/of 7 days · .* short/);
    // two controls per row, never nested
    const more = screen.getByRole('button', { name: 'More options for Radio' });
    expect(within(radio).getByRole('link')).not.toContainElement(more);
    // The Go bag has a kit list: the scope switch shows.
    expect(screen.getByTestId('essentials-scope')).toBeInTheDocument();
    expect(text(screen.getByTestId('es-foot'))).toContain('ANEPC');
  });

  it('hides the scope switch when no bag has a kit list (the custom preset sample)', async () => {
    await loadSample();
    picker();
    await line('radio');
    expect(screen.queryByTestId('essentials-scope')).toBeNull();
    expect(screen.queryByTestId('es-foot')).toBeNull();
  });

  it('a partial per-person line shows "1 of 3" with three segments', async () => {
    await load({
      products: [
        makeProduct('p_roupa', {
          name: 'Muda de roupa',
          categoryId: 'cat_tools_other',
          essentialId: 'clothes',
        }),
      ],
      batches: [
        makeBatch('b_roupa', { productId: 'p_roupa', locationId: 'loc_pantry', quantity: 1 }),
      ],
    });
    picker();
    const clothes = await line('clothes');
    await waitFor(() => expect(clothes.dataset['state']).toBe('partial'));
    expect(text(clothes)).toContain('1 of 3 · one for each person');
    expect(clothes.querySelectorAll('.mp-es-pp i')).toHaveLength(3);
    expect(clothes.querySelectorAll('.mp-es-pp i.on')).toHaveLength(1);
  });

  it('a line opens the add flow for it; a target line opens Scan', async () => {
    await load();
    picker();
    fireEvent.click(within(await line('whistle')).getByRole('link'));
    expect(onNavigate).toHaveBeenLastCalledWith('/add?kind=item&essential=whistle');
    fireEvent.click(await line('water'));
    expect(onNavigate).toHaveBeenLastCalledWith('/tabs/scan');
  });

  it('the "more" menu: add, scan its barcode, link an item I have', async () => {
    await load();
    picker();
    fireEvent.click(await screen.findByTestId('es-more-whistle'));
    const menu = await screen.findByTestId('es-menu');
    // Items in other categories can be linked too (E 6 rule 2), so the link entry is there.
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((b) => b.textContent),
    ).toEqual(['Add a new one', 'Scan its barcode', 'Link an item I have']);
    fireEvent.click(within(menu).getByText('Scan its barcode'));
    expect(onNavigate).toHaveBeenLastCalledWith('/tabs/scan?essential=whistle');
    // A done line also shows what counts.
    fireEvent.click(await screen.findByTestId('es-more-torch'));
    fireEvent.click(within(await screen.findByTestId('es-menu')).getByText('Show what counts'));
    expect(onNavigate).toHaveBeenLastCalledWith('/tabs/inventory/p_lanterna');
  });
});

describe('picker, the scope and the states (artboards 86, 87)', () => {
  it('the bag scope: kit counts, bag card, Packed and the foot', async () => {
    await load();
    picker('loc_go_bag');
    await waitFor(() =>
      expect(text(screen.getByTestId('essentials-count'))).toBe('3 of 11 packed8 still to pack'),
    );
    expect(screen.getByTestId('essentials')).toHaveAttribute('data-scope', 'bag');
    expect(text(screen.getByTestId('es-bag-card'))).toContain('Go bag');
    expect(screen.getByTestId('essentials-scope')).toBeInTheDocument();
    expect(within(screen.getByTestId('es-group-have')).getByRole('heading')).toHaveTextContent(
      'Packed',
    );
    expect(screen.queryByTestId('es-line-water')).toBeNull();
    expect(text(screen.getByTestId('es-foot'))).toContain(
      'Everything you add here goes into the Go bag.',
    );
    fireEvent.click(within(await line('whistle')).getByRole('link'));
    expect(onNavigate).toHaveBeenLastCalledWith(
      '/add?kind=item&location=loc_go_bag&essential=whistle',
    );
  });

  it('switches scope with the segments', async () => {
    await load();
    picker();
    const group = await screen.findByRole('radiogroup', { name: 'Show the checklist for' });
    fireEvent.click(within(group).getByRole('radio', { name: /Go bag/ }));
    expect(onScope).toHaveBeenCalledWith('loc_go_bag');
  });

  it('all done: the head says so and every line is under "Packed"', async () => {
    const products: Product[] = [];
    const batches: Batch[] = [];
    for (const item of PT.kit) {
      products.push(
        makeProduct(`p_all_${item.id}`, {
          name: `All ${item.id}`,
          categoryId: item.categoryId,
          essentialId: item.id,
        }),
      );
      batches.push(
        makeBatch(`b_all_${item.id}`, {
          productId: `p_all_${item.id}`,
          locationId: 'loc_go_bag',
          quantity: item.base + item.perPerson * 3,
        }),
      );
    }
    await load({ products, batches });
    picker('loc_go_bag');
    expect(text(await screen.findByTestId('es-all-done'))).toContain('All 11 essentials done');
    expect(within(screen.getByTestId('es-have')).getAllByRole('link')).toHaveLength(11);
    expect(text(screen.getByTestId('es-foot'))).toContain('Tap a line to add a spare.');
  });
});

describe('the desktop dialog body (E 9, artboard 90)', () => {
  it('is a listbox: arrows move the selection, Enter adds, B scans, the right column follows', async () => {
    await load();
    render(
      <ServicesProvider services={services()}>
        <EssentialsScreen
          desk={{ head: () => null }}
          bagId={null}
          onNavigate={onNavigate}
          onScope={onScope}
          onNoLines={onNoLines}
        />
      </ServicesProvider>,
    );
    const list = await screen.findByRole('listbox');
    const options = within(list).getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(list).toHaveAttribute('aria-activedescendant', options[0]!.id);
    expect(screen.getByRole('complementary', { name: 'Radio' })).toBeInTheDocument();
    expect(text(screen.getByTestId('es-selected'))).toContain('Need 1 · have 0');
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    const second = options[1]!.dataset['testid']!.replace('es-line-', '');
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(onNavigate).toHaveBeenLastCalledWith(`/add?kind=item&essential=${second}`);
    fireEvent.keyDown(list, { key: 'b' });
    expect(onNavigate).toHaveBeenLastCalledWith(`/tabs/scan?essential=${second}`);
    fireEvent.keyDown(list, { key: 'End' });
    expect(options[options.length - 1]).toHaveAttribute('aria-selected', 'true');
    // Single keys pause while typing in the search field.
    const field = screen.getByRole('searchbox');
    onNavigate.mockReset();
    fireEvent.keyDown(field, { key: 'b' });
    expect(onNavigate).not.toHaveBeenCalled();
  });
});

describe('search (artboard 81)', () => {
  it('finds "Rádio" for "radio" and announces the count', async () => {
    await load();
    picker();
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search the checklist' }), {
      target: { value: 'radio' },
    });
    expect(text(await screen.findByTestId('es-matches'))).toBe('1 match');
    expect(screen.getByTestId('es-matches')).toHaveAttribute('role', 'status');
    expect(
      within(screen.getByTestId('es-results')).getByTestId('es-line-radio'),
    ).toBeInTheDocument();
    expect(text(screen.getByTestId('es-add-normal'))).toContain('Add “radio” as a normal item');
  });

  it('with no match says so and offers a normal item with the name', async () => {
    await load();
    picker();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'candles' } });
    expect(text(await screen.findByTestId('es-no-match'))).toBe(
      'Nothing on the checklist matches “candles”.',
    );
    fireEvent.click(screen.getByTestId('es-add-normal'));
    expect(onNavigate).toHaveBeenLastCalledWith('/add?kind=item&name=candles');
    fireEvent.click(screen.getByTestId('es-search-scan'));
    expect(onNavigate).toHaveBeenLastCalledWith('/tabs/scan');
  });
});

describe('linking (E 5.7, E 6, artboard 82)', () => {
  const radio = () => [
    makeProduct('p_radio', { name: 'Rádio portátil', categoryId: 'cat_light_power' }),
  ];
  const radioBatch = () => [
    makeBatch('b_radio', { productId: 'p_radio', locationId: 'loc_garage', quantity: 1 }),
  ];

  it('one name match shows the suggestion; Link it links, Undo restores', async () => {
    await load({ products: radio(), batches: radioBatch() });
    picker();
    const sug = await screen.findByTestId('es-suggest-radio');
    expect(text(sug)).toBe('Rádio portátil in the Garage looks like this.Link it');
    expect(sug.querySelector('b')).toHaveTextContent('Rádio portátil');
    fireEvent.click(within(sug).getByRole('button', { name: 'Link Rádio portátil to Radio' }));
    await waitFor(async () =>
      expect((await productsRepository.getLive('p_radio'))?.essentialId).toBe('radio'),
    );
    await waitFor(async () => expect((await line('radio')).dataset['state']).toBe('done'));
    expect(text(await screen.findByTestId('undo-toast'))).toContain(
      'Linked Rádio portátil to Radio',
    );
    fireEvent.click(within(screen.getByTestId('undo-toast')).getByRole('button', { name: 'Undo' }));
    await waitFor(async () =>
      expect((await productsRepository.getLive('p_radio'))?.essentialId).toBeNull(),
    );
    await waitFor(async () => expect((await line('radio')).dataset['state']).toBe('missing'));
  });

  it('no sentence with two matches; the link sheet writes essentialId and nothing else', async () => {
    await load({
      products: [
        ...radio(),
        makeProduct('p_radio2', { name: 'Rádio a pilhas', categoryId: 'cat_light_power' }),
      ],
      batches: [
        ...radioBatch(),
        makeBatch('b_radio2', { productId: 'p_radio2', locationId: 'loc_pantry', quantity: 1 }),
      ],
    });
    picker();
    await line('radio');
    expect(screen.queryByTestId('es-suggest-radio')).toBeNull();
    const before = await productsRepository.getLive('p_radio2');
    fireEvent.click(screen.getByTestId('es-more-radio'));
    fireEvent.click(await screen.findByTestId('es-menu-link'));
    const sheet = await screen.findByTestId('link-sheet');
    expect(within(sheet).getByRole('heading')).toHaveTextContent('Link an item to “Radio”');
    const options = within(sheet).getAllByRole('radio');
    // Name matches first, then by name; Pilhas AA has no match.
    expect(
      options.map((o) => within(o).getByText(/./, { selector: '.mp-es-t' }).textContent),
    ).toEqual(['Rádio a pilhas', 'Rádio portátil', 'Pilhas AA']);
    expect(document.activeElement).toBe(options[0]);
    fireEvent.click(options[1]!);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Link Rádio portátil' }));
    await waitFor(async () =>
      expect((await productsRepository.getLive('p_radio'))?.essentialId).toBe('radio'),
    );
    const after = await productsRepository.getLive('p_radio2');
    expect(after).toEqual(before);
    await waitFor(async () => expect((await line('radio')).dataset['state']).toBe('done'));
    expect(screen.queryByTestId('link-sheet')).toBeNull();
  });
});

describe('the add flow from a line (artboards 83 to 85)', () => {
  const onLeave = vi.fn();
  const onClose = vi.fn();
  const onAnother = vi.fn();
  const onNext = vi.fn();
  function flow(entry: AddEntry) {
    return render(
      <ServicesProvider services={services()}>
        <AddFlow
          entry={entry}
          onLeave={onLeave}
          onClose={onClose}
          onScanNext={() => undefined}
          onAddAnotherEssential={onAnother}
          onNextEssential={onNext}
          onScanEssential={() => undefined}
        />
      </ServicesProvider>,
    );
  }
  const step = () => screen.getByTestId('add-flow').getAttribute('data-step');

  beforeEach(() => {
    onAnother.mockReset();
    onNext.mockReset();
  });

  it('a torch: title, card, prefilled name, no expiry, quantity 1, chip; Saved with the three buttons', async () => {
    await load();
    flow({ type: 'kind', kind: 'item', essentialId: 'whistle' });
    await waitFor(() => expect(step()).toBe('name'));
    expect(screen.getByTestId('add-essential-title')).toHaveTextContent('Add essential');
    expect(text(screen.getByTestId('essential-card'))).toBe(
      'WhistleOn your essentials checklist · need 1, have 0',
    );
    expect(screen.getByRole('heading', { name: 'What do you call it?' })).toBeInTheDocument();
    expect(screen.getByTestId('add-name')).toHaveValue('Whistle');
    fireEvent.click(screen.getByTestId('add-continue'));
    await waitFor(() => expect(step()).toBe('qty'));
    expect(screen.getByTestId('qty-value')).toHaveTextContent('1');
    expect(screen.queryByTestId('pack-6')).toBeNull();
    expect(screen.getByText('You need 1.')).toBeInTheDocument();
    expect(text(screen.getByTestId('essential-qty-line'))).toBe(
      'Whistle: 0 → 1 of 1. That completes it.',
    );
    const chip = screen.getByRole('button', {
      name: 'Linked to the checklist line Whistle. Change',
    });
    expect(chip).toHaveAttribute('data-chip', 'essential');
    expect(screen.getByRole('button', { name: 'No expiry' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('qty-done'));
    await waitFor(() => expect(step()).toBe('loc'));
    fireEvent.click(screen.getByTestId('loc-loc_pantry'));
    await screen.findByTestId('add-saved');
    await waitFor(() =>
      expect(text(screen.getByTestId('saved-essential-title'))).toBe('Whistle is done'),
    );
    await waitFor(() =>
      expect(text(screen.getByTestId('saved-essential-count'))).toBe(
        'Essentials 4 → 5 of 14. 9 still to add',
      ),
    );
    expect(screen.queryByTestId('scan-next')).toBeNull();
    expect(screen.getByTestId('saved-another')).toHaveTextContent('Add another essential');
    expect(screen.getByTestId('saved-next')).toHaveTextContent(/^Next on the list: /);
    expect(screen.getByTestId('saved-done')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('saved-another'));
    expect(onAnother).toHaveBeenCalled();
    const saved = (await productsRepository.list()).find((p) => p.name === 'Whistle');
    expect(saved).toMatchObject({
      essentialId: 'whistle',
      unit: 'unit',
      categoryId: 'cat_tools_other',
    });
  });

  it('usual medication asks the expiry; clothes start at what is needed', async () => {
    await load();
    flow({ type: 'kind', kind: 'item', essentialId: 'clothes' });
    await waitFor(() => expect(step()).toBe('name'));
    fireEvent.click(screen.getByTestId('add-continue'));
    await waitFor(() => expect(step()).toBe('qty'));
    expect(screen.getByTestId('qty-value')).toHaveTextContent('3');
    expect(screen.getByText('One for each person: you need 3 and have 0.')).toBeInTheDocument();
    cleanup();
    flow({ type: 'kind', kind: 'item', essentialId: 'hygiene' });
    await waitFor(() => expect(step()).toBe('name'));
    fireEvent.click(screen.getByTestId('add-continue'));
    await waitFor(() => expect(step()).toBe('exp'));
  });

  it('"Don\'t link to the checklist" clears the line for this add', async () => {
    await load();
    flow({ type: 'kind', kind: 'item', essentialId: 'cash' });
    await waitFor(() => expect(step()).toBe('name'));
    fireEvent.click(screen.getByTestId('add-continue'));
    await waitFor(() => expect(step()).toBe('qty'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Linked to the checklist line Cash. Change' }),
    );
    fireEvent.click(await screen.findByTestId('es-menu-unlink'));
    await waitFor(() => expect(screen.queryByTestId('add-essential-title')).toBeNull());
    expect(screen.queryByRole('button', { name: /Linked to the checklist line/ })).toBeNull();
  });

  it('the last line: Saved says the list is done and offers Done alone', async () => {
    const products: Product[] = [];
    const batches: Batch[] = [];
    for (const item of PT.kit.filter((i) => i.id !== 'whistle')) {
      products.push(
        makeProduct(`p_all_${item.id}`, {
          name: `All ${item.id}`,
          categoryId: item.categoryId,
          essentialId: item.id,
        }),
      );
      batches.push(
        makeBatch(`b_all_${item.id}`, {
          productId: `p_all_${item.id}`,
          locationId: 'loc_go_bag',
          quantity: item.base + item.perPerson * 3,
        }),
      );
    }
    await load({ products, batches });
    flow({ type: 'kind', kind: 'item', essentialId: 'whistle', locationId: 'loc_go_bag' });
    await waitFor(() => expect(step()).toBe('name'));
    expect(text(screen.getByTestId('essential-card'))).toContain(
      'On the Go bag kit list · need 1, have 0',
    );
    fireEvent.click(screen.getByTestId('add-continue'));
    await waitFor(() => expect(step()).toBe('qty'));
    fireEvent.click(screen.getByTestId('qty-done'));
    await screen.findByTestId('add-saved');
    await waitFor(() =>
      expect(text(screen.getByTestId('saved-essential-title'))).toBe('All 11 essentials done'),
    );
    expect(screen.queryByTestId('saved-another')).toBeNull();
    expect(screen.queryByTestId('saved-next')).toBeNull();
    expect(screen.getByTestId('saved-done')).toBeInTheDocument();
  });

  it('in pt-PT the card and the title are translated', async () => {
    await load();
    await act(() => setLanguage('pt-PT'));
    flow({ type: 'kind', kind: 'item', essentialId: 'whistle' });
    await waitFor(() => expect(step()).toBe('name'));
    expect(screen.getByTestId('add-essential-title')).toHaveTextContent('Adicionar essencial');
    expect(text(screen.getByTestId('essential-card'))).toContain(
      'Na sua lista de essenciais · precisa de 1, tem 0',
    );
  });
});
