// SPDX-License-Identifier: GPL-3.0-only
// The Expiring screen over fake-indexeddb with the canvas sample household (Appendix A, 24 Nov 2026,
// docs/architecture.md 19 T11): sections and counts, titles from the configured thresholds, the
// order toggle, every action on the whole batch with Undo, refill, snooze, the tab badge and S6.
import { IonApp } from '@ionic/react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsRepository } from '../../../data/repositories';
import { makeBatch, makeProduct } from '../../../../tests/fixtures/sample-household';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { PHOTOS } from '../../illustrations/registry';
import { setAppMode } from '../../theme/mode';
import ExpiringScreen from './ExpiringScreen';

const push = vi.fn();
vi.mock('@ionic/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ionic/react')>();
  return { ...actual, useIonRouter: () => ({ push }) };
});

let h: Harness;
let services: FakeServices;

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(async () => {
  setAppMode('ios');
  push.mockReset();
  h = await setupData();
  services = createFakeServices(h.clock);
  // An English device: dates read "24 Nov 2026" (docs/architecture.md 14.4).
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
});

afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await setLanguage('en');
});

async function renderScreen() {
  const view = render(
    <IonApp>
      <MemoryRouter initialEntries={['/tabs/expiring']}>
        <ServicesProvider services={services}>
          <ExpiringScreen />
        </ServicesProvider>
      </MemoryRouter>
    </IonApp>,
  );
  await screen.findByTestId('page-expiring');
  return view;
}

const rows = () => screen.queryAllByTestId('expiring-row');
const rowById = (id: string) => rows().find((r) => r.getAttribute('data-batch-id') === id)!;
const ids = () => rows().map((r) => r.getAttribute('data-batch-id'));
const names = () => rows().map((r) => r.querySelector('.mp-exp-t')!.textContent);
const sectionText = (id: string) => screen.getByTestId(`section-${id}`).textContent;

/** Opens the press-and-hold menu of a row (the context-menu event is what a long press raises). */
function openMenu(id: string) {
  fireEvent.contextMenu(within(rowById(id)).getByTestId('expiring-row-fg'));
  return screen.getByTestId('expiring-menu');
}

const batch = (id: string) => h.db.batches.get(id);

describe('with the sample household', () => {
  beforeEach(async () => {
    await loadSample();
  });

  it('shows the header, the five sections and their counts', async () => {
    await renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('expiring-count')).toHaveTextContent(
        '8 batches to act on in the next 90 days',
      ),
    );
    expect(sectionText('expired')).toBe('Expired1');
    expect(sectionText('d7')).toBe('Within 7 days2');
    expect(sectionText('d30')).toBe('Within 30 days2');
    expect(sectionText('d90')).toBe('Within 90 days3');
    expect(sectionText('later')).toBe('Next after that');
    // 8 to act on, then "Next after that": the first 5 `later` batches by due date (§8.4).
    expect(ids()).toEqual([
      'b_paracetamol',
      'b_leite_a',
      'b_bolachas_a',
      'b_jerrican',
      'b_barras',
      'b_esparguete_a',
      'b_pessego_a',
      'b_racao',
      'b_kit',
      'b_leite_b',
      'b_agua15_pantry',
      'b_agua05',
      'b_bolachas_b',
    ]);
  });

  it('writes the quantity, date and badge of each row as the artboard does', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    const text = (id: string) => rowById(id).textContent;
    expect(text('b_paracetamol')).toContain('20 tablets · Bathroom');
    expect(text('b_paracetamol')).toContain('24 days ago');
    expect(text('b_paracetamol')).toContain('31 Oct 2026');
    // "X of Y": the batch quantity of the product total (§8.4).
    expect(text('b_leite_a')).toContain('2 of 6 cartons · Pantry');
    expect(text('b_leite_a')).toContain('4 days');
    expect(text('b_barras')).toContain('6 bars · Pantry');
    expect(text('b_esparguete_a')).toContain('2 of 5 packs · Pantry');
    expect(text('b_agua15_pantry')).toContain('6 of 18 bottles · Pantry');
    expect(text('b_agua15_pantry')).toContain('127 days');
    expect(text('b_kit')).toContain('1 kit · Go bag');
    expect(text('b_kit')).toContain('96 days');
    // Self-filled water: container line, fill date and interval, "Refill 18 days".
    const jerrican = text('b_jerrican');
    expect(jerrican).toContain('2 containers · 20 L · Garage');
    expect(jerrican).toContain('Filled 12 Jun 2026 · refill every 6 months');
    expect(jerrican).toContain('Refill 18 days');
    expect(jerrican).toContain('12 Dec 2026');
  });

  it('titles the sections with the configured thresholds, not 7 / 30 / 90', async () => {
    await settingsRepository.update({
      alertThresholds: [
        { days: 120, enabled: true },
        { days: 40, enabled: true },
        { days: 10, enabled: false },
      ],
    });
    await renderScreen();
    await waitFor(() => expect(screen.queryByTestId('section-d90')).not.toBeNull());
    await waitFor(() => expect(sectionText('d7')).toBe('Within 10 days2'));
    expect(sectionText('d30')).toBe('Within 40 days3');
    expect(sectionText('d90')).toBe('Within 120 days4');
    expect(screen.getByTestId('expiring-count')).toHaveTextContent(
      '10 batches to act on in the next 120 days',
    );
  });

  it('"Use oldest first" lists every batch by due date, undated last', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    fireEvent.click(screen.getByTestId('order-oldest'));
    expect(screen.getByTestId('order-oldest')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('order-urgency')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByTestId('section-d7')).toBeNull();
    expect(rows()).toHaveLength(25);
    expect(ids().slice(0, 5)).toEqual([
      'b_paracetamol',
      'b_leite_a',
      'b_bolachas_a',
      'b_jerrican',
      'b_barras',
    ]);
    expect(ids().slice(-4).sort()).toEqual(['b_fosforos', 'b_gas', 'b_lanterna', 'b_mel']);
    fireEvent.click(screen.getByTestId('order-urgency'));
    expect(screen.getByTestId('section-d7')).toBeInTheDocument();
  });

  it('Used from the menu takes the whole batch; Undo brings it back', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    const menu = openMenu('b_leite_a');
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Used',
      'Replaced',
      'Donate',
      'Remind me in 7 days',
      'Cancel',
    ]);
    fireEvent.click(within(menu).getByTestId('menu-used'));
    await waitFor(() => expect(ids()).not.toContain('b_leite_a'));
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Used 2 × Leite UHT meio-gordo 1 L');
    expect((await batch('b_leite_a'))?.deletedAt).not.toBeNull();
    expect(screen.getByTestId('expiring-count')).toHaveTextContent('7 batches to act on');

    fireEvent.click(within(screen.getByTestId('undo-toast')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ids()).toContain('b_leite_a'));
    const restored = await batch('b_leite_a');
    expect(restored?.deletedAt).toBeNull();
    expect(restored?.quantity).toBe(2);
    expect(screen.queryByTestId('undo-toast')).toBeNull();
  });

  it('Replaced (swipe button) takes the batch, opens the add flow for the product, and can be undone', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    fireEvent.click(within(rowById('b_bolachas_a')).getByTestId('swipe-replaced'));
    await waitFor(() => expect(ids()).not.toContain('b_bolachas_a'));
    expect(push).toHaveBeenCalledWith('/add?productId=p_bolachas');
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Replaced 1 × Bolachas Maria 200 g');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ids()).toContain('b_bolachas_a'));
    expect((await batch('b_bolachas_a'))?.quantity).toBe(1);
  });

  it('Donate takes the whole batch and can be undone', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    fireEvent.click(within(openMenu('b_esparguete_a')).getByTestId('menu-donate'));
    await waitFor(() => expect(ids()).not.toContain('b_esparguete_a'));
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Donated 2 × Esparguete 500 g');
    expect((await h.db.stockEvents.toArray()).map((e) => [e.type, e.quantityBefore])).toContainEqual([
      'donate',
      2,
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ids()).toContain('b_esparguete_a'));
  });

  it('Remind me in 7 days snoozes the batch out of the list and the count; Undo restores it', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    fireEvent.click(within(openMenu('b_barras')).getByTestId('menu-snooze'));
    await waitFor(() => expect(ids()).not.toContain('b_barras'));
    expect((await batch('b_barras'))?.snoozedUntil).toBe('2026-12-01');
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Reminder for Barras de cereais in 7 days');
    expect(screen.getByTestId('expiring-count')).toHaveTextContent('7 batches to act on');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ids()).toContain('b_barras'));
    expect((await batch('b_barras'))?.snoozedUntil).toBeNull();
  });

  it('self-filled water: Refilled replaces Replaced, Donate is hidden, and Undo restores the fill date', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    const menu = openMenu('b_jerrican');
    expect(within(menu).queryByTestId('menu-donate')).toBeNull();
    expect(within(menu).queryByTestId('menu-replaced')).toBeNull();
    expect(within(menu).getByTestId('menu-refilled')).toHaveTextContent('Refilled');
    fireEvent.click(within(menu).getByTestId('menu-refilled'));
    await waitFor(() =>
      expect(screen.getByTestId('undo-toast')).toHaveTextContent('Refilled Jerrican 10 L'),
    );
    expect((await batch('b_jerrican'))?.filledOn).toBe('2026-11-24');
    // Refill by 24 May 2027: it leaves the 30-day section for "Next after that".
    await waitFor(() => expect(rowById('b_jerrican').textContent).toContain('Refill 181 days'));
    expect(screen.getByTestId('expiring-count')).toHaveTextContent('7 batches to act on');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rowById('b_jerrican').textContent).toContain('Refill 18 days'));
    expect((await batch('b_jerrican'))?.filledOn).toBe('2026-06-12');
    expect(push).not.toHaveBeenCalled();
  });

  it('the swipe buttons of a self-filled row are Used, Refilled and More (Remind only)', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    const group = within(rowById('b_jerrican')).getByRole('group');
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Used',
      'Refilled',
      'More',
    ]);
    expect(within(group).getByRole('button', { name: 'More: Remind me in 7 days' })).toBeInTheDocument();
  });

  it('swiping a row sideways reveals Used, Replaced and More; a tap on the row closes it', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    const item = rowById('b_leite_a');
    const fg = within(item).getByTestId('expiring-row-fg');
    const group = within(item).getByRole('group', { name: 'Quick actions for Leite UHT meio-gordo 1 L' });
    expect(group).not.toHaveClass('mp-exp-actions--shown');
    fireEvent.pointerDown(fg, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 100 });
    fireEvent.pointerMove(fg, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 102 });
    fireEvent.pointerMove(fg, { pointerId: 1, pointerType: 'touch', clientX: 60, clientY: 103 });
    fireEvent.pointerUp(fg, { pointerId: 1, pointerType: 'touch', clientX: 60, clientY: 103 });
    await waitFor(() => expect(group).toHaveClass('mp-exp-actions--shown'));
    expect(fg.style.transform).toBe('translateX(-216px)');
    // The click that ends a swipe (it lands on the wrapper) neither opens the item nor closes the row.
    fireEvent.click(fg);
    expect(group).toHaveClass('mp-exp-actions--shown');
    expect(push).not.toHaveBeenCalled();
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Used',
      'Replaced',
      'More',
    ]);
    expect(
      within(group).getByRole('button', { name: 'More: Donate, Remind me in 7 days' }),
    ).toBeInTheDocument();
    // A tap on a swiped-open row closes it instead of opening the item; the next tap opens it.
    const link = within(item).getByRole('link');
    const tap = () => {
      fireEvent.pointerDown(fg, { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 100 });
      fireEvent.pointerUp(fg, { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 100 });
      fireEvent.click(link);
    };
    tap();
    await waitFor(() => expect(group).not.toHaveClass('mp-exp-actions--shown'));
    expect(push).not.toHaveBeenCalled();
    tap();
    expect(push).toHaveBeenCalledWith('/tabs/inventory/p_leite');
  });

  it('a long press opens the menu; moving first makes it a scroll instead', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    vi.useFakeTimers();
    try {
      const fg = within(rowById('b_bolachas_a')).getByTestId('expiring-row-fg');
      fireEvent.pointerDown(fg, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
      fireEvent.pointerMove(fg, { pointerId: 1, pointerType: 'touch', clientX: 101, clientY: 130 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.queryByTestId('expiring-menu')).toBeNull();
      fireEvent.pointerDown(fg, { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 100 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.getByTestId('expiring-menu')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the menu closes with Cancel and Escape without acting', async () => {
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    openMenu('b_esparguete_a');
    fireEvent.click(screen.getByTestId('menu-cancel'));
    expect(screen.queryByTestId('expiring-menu')).toBeNull();
    openMenu('b_esparguete_a');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('expiring-menu')).toBeNull();
    expect(screen.queryByTestId('undo-toast')).toBeNull();
    expect(rows()).toHaveLength(13);
  });

  it('is in Portuguese in pt-PT', async () => {
    await setLanguage('pt-PT');
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    expect(screen.getByTestId('expiring-count')).toHaveTextContent(
      '8 lotes para tratar nos próximos 90 dias',
    );
    expect(sectionText('d7')).toBe('Em 7 dias2');
    expect(screen.getByTestId('order-oldest')).toHaveTextContent('Usar o mais antigo');
    expect(rowById('b_jerrican').textContent).toContain('Jerrican 10 L (enchido por si)');
    expect(rowById('b_jerrican').textContent).toContain('Reencher 18 dias');
  });
});

describe('S6: nothing to act on', () => {
  const addBatch = async (expiryDate: string | null) => {
    await h.db.products.add(
      makeProduct('p_sal', { name: 'Sal', categoryId: 'cat_food', unit: 'pack' }),
    );
    await h.db.batches.add(
      makeBatch('b_sal', {
        productId: 'p_sal',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate,
        expiryPrecision: expiryDate ? 'day' : 'none',
      }),
    );
  };

  it('shows the empty state on an empty inventory', async () => {
    await renderScreen();
    const empty = await screen.findByTestId('expiring-empty');
    expect(empty).toHaveTextContent('Nothing to act on');
    // §13.3, §13.6: the empty state shows the `clipboard` photograph (a blank list).
    expect(empty.querySelector('img')?.getAttribute('src')).toBe(PHOTOS.clipboard.src);
    expect(screen.queryByTestId('expiring-count')).toBeNull();
    expect(screen.queryByTestId('order-oldest')).toBeNull();
  });

  it('names the next due date when only later batches exist', async () => {
    await addBatch('2027-03-31');
    await renderScreen();
    expect(await screen.findByTestId('expiring-empty')).toHaveTextContent('Next due 31 Mar 2027');
    // The toggle stays: "Use oldest first" still lists the batch.
    fireEvent.click(screen.getByTestId('order-oldest'));
    expect(names()).toEqual(['Sal']);
  });

  it('has no date line when nothing is dated', async () => {
    await addBatch(null);
    await renderScreen();
    expect(await screen.findByTestId('expiring-empty')).not.toHaveTextContent('Next due');
  });

  it('appears after the last batch to act on is used; Undo brings the row back', async () => {
    await addBatch('2026-11-30');
    await renderScreen();
    await screen.findAllByTestId('expiring-row');
    fireEvent.click(within(openMenu('b_sal')).getByTestId('menu-used'));
    expect(await screen.findByTestId('expiring-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(names()).toEqual(['Sal']));
  });
});
