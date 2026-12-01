// SPDX-License-Identifier: GPL-3.0-only
// UI tests of item detail (docs/architecture.md 19 T10) on the canvas sample household (Appendix A,
// 24 Nov 2026): the Atum use and undo numbers, oldest first, the 6 s toast, edit validation and E4,
// merge on collision, hidden rows, the suggestion card, History, S7, E5 and E6.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { scanCacheRepository } from '../../../data/repositories';
import * as dataOps from '../../../data/operations';
import { makeBatch, makeProduct } from '../../../../tests/fixtures/sample-household';
import type { ScanCacheEntry } from '../../../domain/types';
import { initI18n, setLanguage } from '../../../i18n';
import { addBatchPath } from '../../../routes';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { DeletedItemToast } from '../../components/DeletedItemToast';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { ItemDetail } from './ItemDetail';

// jsdom cannot run Ionic's sheet animations and teleports (the real sheet is covered by the
// Playwright test and the screenshots), so the sheet is a plain container here.
vi.mock('@ionic/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ionic/react')>();
  return {
    ...actual,
    IonModal: ({
      isOpen,
      children,
      ...rest
    }: {
      isOpen: boolean;
      children: ReactNode;
      'data-testid'?: string;
    }) => (isOpen ? <div data-testid={rest['data-testid']}>{children}</div> : null),
  };
});

let h: Harness;
let services: FakeServices;
const onBack = vi.fn();
const onAddBatch = vi.fn();
const onOpenProduct = vi.fn();
const onDeleted = vi.fn();

beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});

beforeEach(async () => {
  h = await setupData();
  await loadSample();
  services = createFakeServices(h.clock);
  // An English device: dates read "24 Nov 2026" (docs/architecture.md 14.4).
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  onBack.mockReset();
  onAddBatch.mockReset();
  onOpenProduct.mockReset();
  onDeleted.mockReset();
});

afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await setLanguage('en');
});

function open(productId: string, wrap: (children: ReactNode) => ReactNode = (c) => c) {
  return render(
    <ServicesProvider services={services}>
      {wrap(
        <ItemDetail
          productId={productId}
          onBack={onBack}
          onAddBatch={onAddBatch}
          onOpenProduct={onOpenProduct}
          onDeleted={onDeleted}
        />,
      )}
    </ServicesProvider>,
  );
}

const tile = (name: 'quantity' | 'counted' | 'expiry') => within(screen.getByTestId(`tile-${name}`));
const liveBatches = async (productId: string) =>
  (await services.repositories.batches.list()).filter((b) => b.productId === productId);

describe('header photo tile (docs/design/photo-tiles.md)', () => {
  const photo = () => document.querySelector('.mp-item__head img[data-photo]');

  it('shows a decorative 72 px photograph of the category beside the name', async () => {
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(photo()).toHaveAttribute('data-photo', 'cans');
    expect(photo()).toHaveAttribute('alt', '');
    expect(photo()).toHaveAttribute('aria-hidden', 'true');
    expect(photo()).toHaveAttribute('width', '72');
  });

  it('a self-filled container shows the jerricans; a pane shows the 96 px tile', async () => {
    const { unmount } = open('p_jerrican');
    await screen.findByRole('heading', { name: 'Jerrican 10 L' });
    expect(photo()).toHaveAttribute('data-photo', 'waterTank');
    unmount();
    render(
      <ServicesProvider services={services}>
        <ItemDetail
          productId="p_jerrican"
          onBack={onBack}
          onAddBatch={onAddBatch}
          onOpenProduct={onOpenProduct}
          onDeleted={onDeleted}
          pane={{ closeLabel: 'Close' }}
        />
      </ServicesProvider>,
    );
    await screen.findByTestId('pane-heading');
    expect(photo()).toHaveAttribute('width', '96');
  });
});

describe('tiles (§8.2)', () => {
  it('Água mineral: 18 bottles, 27 L and 2.7 days of water, Mar 2027', async () => {
    open('p_agua15');
    await screen.findByRole('heading', { name: 'Água mineral 1.5 L' });
    expect(screen.getByText('Water · sealed bottle')).toBeInTheDocument();
    expect(tile('quantity').getByText('18')).toBeInTheDocument();
    expect(tile('quantity').getByText('bottles')).toBeInTheDocument();
    expect(tile('counted').getByText('27 L')).toBeInTheDocument();
    expect(tile('counted').getByText('2.7 days of water')).toBeInTheDocument();
    expect(tile('expiry').getByText('Mar 2027')).toBeInTheDocument();
    expect(tile('expiry').getByText('first of 2 dates')).toBeInTheDocument();
  });

  it('Atum: 10 cans, 2,300 kcal, Sep 2029; subtitle with kcal each', async () => {
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(screen.getByText('Food · can · 230 kcal each')).toBeInTheDocument();
    expect(tile('quantity').getByText('10')).toBeInTheDocument();
    expect(tile('counted').getByText('2,300')).toBeInTheDocument();
    // Three-letter months as on the artboard (formatMonth trims en-GB's "Sept").
    expect(tile('expiry').getByText('Sep 2029')).toBeInTheDocument();
  });

  it('an expired batch is not counted (§8.2) and a product without kcal says so', async () => {
    open('p_mel');
    await screen.findByRole('heading', { name: 'Mel 500 g' });
    expect(tile('counted').getByText('Not counted')).toBeInTheDocument();
    expect(tile('counted').getByText('add the kcal in Edit')).toBeInTheDocument();
  });

  it('a product that counts toward nothing has two tiles', async () => {
    open('p_paracetamol');
    await screen.findByRole('heading', { name: 'Paracetamol 500 mg' });
    expect(screen.getByTestId('item-tiles')).toHaveAttribute('data-count', '2');
    expect(screen.queryByTestId('tile-counted')).not.toBeInTheDocument();
  });
});

describe('Use (§8.5, §11.3) and Undo (§4.8)', () => {
  it('Atum: Use 1 takes 10 to 9 and 2,300 to 2,070 kcal; Undo restores both', async () => {
    open('p_atum');
    fireEvent.click(await screen.findByRole('button', { name: 'Use 1 can' }));

    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Used 1 × Atum em azeite 120 g');
    await waitFor(() => expect(tile('quantity').getByText('9')).toBeInTheDocument());
    expect(tile('quantity').getByText('cans, was 10')).toBeInTheDocument();
    expect(tile('counted').getByText('2,070')).toBeInTheDocument();
    expect(tile('counted').getByText('kcal, was 2,300')).toBeInTheDocument();
    expect((await liveBatches('p_atum'))[0]?.quantity).toBe(9);
    // §10.8.3: "Use" is not in the haptics map (success is for Saved and a decoded barcode).
    expect(services.platform.calls.haptics).toEqual([]);

    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(tile('quantity').getByText('10')).toBeInTheDocument());
    expect(tile('counted').getByText('2,300')).toBeInTheDocument();
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect((await liveBatches('p_atum'))[0]?.quantity).toBe(10);
  });

  it('oldest first: the helper names the Pantry batch, "Use first" is on it, and 8 span two batches', async () => {
    open('p_agua15');
    const helper = await screen.findByTestId('use-helper');
    expect(helper).toHaveTextContent('Taken from the oldest batch first: Pantry, expires 31 Mar 2027.');

    const rows = screen.getAllByTestId('batch-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0] as HTMLElement).getByText('6 bottles · 9 L')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('Use first')).toBeInTheDocument();
    // label-check.md §6.4: each row leads with its date, then quantity, place and days left.
    expect(within(rows[0] as HTMLElement).getByTestId('batch-date')).toHaveTextContent('Mar 2027');
    expect(within(rows[0] as HTMLElement).getByTestId('batch-meta')).toHaveTextContent('6 bottles · 9 L·Pantry·in 127 days');
    expect(within(rows[1] as HTMLElement).getByText('12 bottles · 18 L')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).queryByText('Use first')).not.toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByTestId('batch-date')).toHaveTextContent('Nov 2027');
    expect(within(rows[1] as HTMLElement).getByTestId('batch-meta')).toHaveTextContent('in 371 days');

    const more = screen.getByRole('button', { name: 'One more' });
    for (let i = 0; i < 7; i += 1) fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'Use 8 bottles' })).toBeInTheDocument();
    expect(screen.getByTestId('use-helper')).toHaveTextContent(
      'Taken from the oldest batches first: 6 from Pantry, 2 from Garage.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Use 8 bottles' }));
    await screen.findByTestId('undo-toast');
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(1));
    const left = await liveBatches('p_agua15');
    expect(left[0]?.locationId).toBe('loc_garage');
    expect(left[0]?.quantity).toBe(10);
  });

  it('E5: the stepper stops at the total', async () => {
    open('p_jerrican');
    const more = await screen.findByRole('button', { name: 'One more' });
    fireEvent.click(more);
    fireEvent.click(more);
    fireEvent.click(more);
    expect(screen.getByRole('group', { name: 'Amount to use' })).toHaveTextContent('2');
    expect(more).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use 2 containers' })).toBeInTheDocument();
    expect(screen.getByTestId('use-helper')).toHaveTextContent(
      'Taken from the oldest batch first: Garage, refill by 12 Dec 2026.',
    );
  });

  it('E6: Undo after the batch changed says so and changes nothing', async () => {
    open('p_atum');
    fireEvent.click(await screen.findByRole('button', { name: 'Use 1 can' }));
    const toast = await screen.findByTestId('undo-toast');
    await waitFor(() => expect(tile('quantity').getByText('9')).toBeInTheDocument());
    // Another screen changed the batch after the Use.
    const [batch] = await liveBatches('p_atum');
    h.clock.advance(1000);
    await act(async () => {
      await dataOps.editBatch((batch as { id: string }).id, { quantity: 7 });
    });
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(screen.getByTestId('undo-toast')).toHaveTextContent('Could not undo. The item changed.'),
    );
    expect((await liveBatches('p_atum'))[0]?.quantity).toBe(7);
  });
});

describe('the Undo toast lasts 6 s', () => {
  it('goes away after 6000 ms, not before', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      open('p_atum');
      const use = await vi.waitFor(() => screen.getByRole('button', { name: 'Use 1 can' }));
      fireEvent.click(use);
      await vi.waitFor(() => expect(screen.getByTestId('undo-toast')).toBeInTheDocument());
      act(() => {
        vi.advanceTimersByTime(5900);
      });
      expect(screen.getByTestId('undo-toast')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
      // The tiles stop saying "was" with the toast.
      expect(tile('quantity').getByText('cans')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Edit (§4.6, E4)', () => {
  async function openEdit(productId = 'p_atum') {
    open(productId);
    fireEvent.click(await screen.findByTestId('item-edit'));
    return screen.findByTestId('edit-form');
  }

  it('saves a new name and notes through the repository', async () => {
    const form = await openEdit();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Atum ao natural 120 g' } });
    fireEvent.change(within(form).getByLabelText('Notes'), { target: { value: 'Two for the go bag.' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    await screen.findByRole('heading', { name: 'Atum ao natural 120 g' });
    const product = await services.repositories.products.get('p_atum');
    expect(product?.name).toBe('Atum ao natural 120 g');
    expect(product?.notes).toBe('Two for the go bag.');
    expect(await screen.findByTestId('notes')).toHaveTextContent('Two for the go bag.');
  });

  it('validates: empty name, short barcode, bad size, kcal basis', async () => {
    const form = await openEdit();
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: '   ' } });
    fireEvent.change(within(form).getByLabelText('Barcode'), { target: { value: '123' } });
    fireEvent.change(within(form).getByLabelText('Volume of one'), { target: { value: 'lots' } });
    fireEvent.change(within(form).getByLabelText('Energy per 100 g or 100 ml (kcal)'), { target: { value: '230' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    expect(await within(form).findByText('Enter a name of up to 120 characters.')).toBeInTheDocument();
    expect(within(form).getByText('Use 8 to 14 digits.')).toBeInTheDocument();
    expect(within(form).getByText('Enter a size from 1 ml to 1,000 L, like 1.5 L.')).toBeInTheDocument();
    expect(within(form).getByText('Choose per 100 g or per 100 ml.')).toBeInTheDocument();
    // Nothing was written.
    expect((await services.repositories.products.get('p_atum'))?.name).toBe('Atum em azeite 120 g');
  });

  it('E4: a barcode that belongs to another product names it and links to it', async () => {
    const form = await openEdit();
    fireEvent.change(within(form).getByLabelText('Barcode'), { target: { value: '5601045300150' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    expect(
      await within(form).findByText('This barcode belongs to Água mineral 1.5 L'),
    ).toBeInTheDocument();
    fireEvent.click(within(form).getByRole('button', { name: 'Open Água mineral 1.5 L' }));
    expect(onOpenProduct).toHaveBeenCalledWith('p_agua15');
    expect((await services.repositories.products.get('p_atum'))?.barcode).toBeNull();
  });

  it('covers unit, size, energy, usual place and the checklist item', async () => {
    const form = await openEdit('p_lanterna');
    fireEvent.change(within(form).getByLabelText('Usual place'), { target: { value: 'loc_garage' } });
    fireEvent.change(within(form).getByLabelText('Checklist item'), { target: { value: 'torch' } });
    fireEvent.change(within(form).getByLabelText('Weight of one'), { target: { value: '0.25 kg' } });
    fireEvent.change(within(form).getByLabelText('Energy of one (kcal)'), { target: { value: '12' } });
    fireEvent.change(within(form).getByLabelText('Unit name'), { target: { value: 'lamp' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    await waitFor(async () => expect((await services.repositories.products.get('p_lanterna'))?.massG).toBe(250));
    const saved = await services.repositories.products.get('p_lanterna');
    expect(saved).toMatchObject({
      usualLocationId: 'loc_garage',
      essentialId: 'torch',
      kcalPerUnit: 12,
      unit: 'custom',
      unitLabel: 'lamp',
    });
  });

  it('a renamed Open Food Facts product is no longer attributed to it', async () => {
    const form = await openEdit('p_agua15');
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Água da serra 1.5 L' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    await screen.findByRole('heading', { name: 'Água da serra 1.5 L' });
    expect((await services.repositories.products.get('p_agua15'))?.source).toBe('manual');
    await waitFor(() => expect(screen.queryByTestId('off-attribution')).not.toBeInTheDocument());
  });
});

// The owner's iPhone report (26 Nov 2026): "Tostas de trigo" (Continente, 5601312178866) with
// 389 kcal per 100 g and no weight said "Not counted, add the kcal in Edit", and Edit "stayed in
// edit mode always".
describe('Delete item (owner report, 27 Nov 2026)', () => {
  const openEdit = async (productId: string, name: string) => {
    open(productId, (c) => (
      <>
        {c}
        <DeletedItemToast />
      </>
    ));
    await screen.findByRole('heading', { name });
    fireEvent.click(screen.getByTestId('item-edit'));
    return screen.findByTestId('item-delete');
  };

  it('the button is the last thing in the Edit sheet; the confirm says what goes, with the plural', async () => {
    const del = await openEdit('p_agua15', 'Água mineral 1.5 L');
    expect(del).toHaveTextContent('Delete item');
    const form = screen.getByTestId('edit-sheet').querySelector('form');
    expect(form?.lastElementChild).toBe(del);
    fireEvent.click(del);
    const confirm = screen.getByTestId('item-delete-confirm');
    expect(confirm).toHaveAttribute('role', 'alertdialog');
    expect(confirm).toHaveTextContent('Delete Água mineral 1.5 L? Its 2 batches (18 bottles) will leave your stock.');
    expect(screen.getByTestId('item-delete-keep')).toHaveFocus();
  });

  it('one batch says "1 batch"; no batches says so and nothing is promised to leave', async () => {
    const del = await openEdit('p_atum', 'Atum em azeite 120 g');
    fireEvent.click(del);
    expect(screen.getByTestId('item-delete-confirm')).toHaveTextContent('Its 1 batch (10 cans) will leave your stock.');
    cleanup();
    await dataOps.removeBatch('b_mel', 'use');
    fireEvent.click(await openEdit('p_mel', 'Mel 500 g'));
    expect(screen.getByTestId('item-delete-confirm')).toHaveTextContent('Delete Mel 500 g? It has no batches, so your stock does not change.');
  });

  it('Escape closes only the confirm and focus returns to the button; Keep does the same', async () => {
    const del = await openEdit('p_atum', 'Atum em azeite 120 g');
    fireEvent.click(del);
    fireEvent.keyDown(screen.getByTestId('item-delete-keep'), { key: 'Escape' });
    expect(screen.queryByTestId('item-delete-confirm')).toBeNull();
    expect(screen.getByTestId('edit-sheet')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('item-delete')).toHaveFocus());
    fireEvent.click(screen.getByTestId('item-delete'));
    fireEvent.click(screen.getByTestId('item-delete-keep'));
    await waitFor(() => expect(screen.getByTestId('item-delete')).toHaveFocus());
    expect((await services.repositories.products.get('p_atum'))?.deletedAt).toBeNull();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('Delete leaves quietly: no "not here" page, one toast "Deleted …" with Undo that brings it back', async () => {
    fireEvent.click(await openEdit('p_atum', 'Atum em azeite 120 g'));
    fireEvent.click(screen.getByTestId('item-delete-yes'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('item-not-found')).toBeNull();
    expect(screen.queryByText('This item is not here any more')).toBeNull();
    expect((await liveBatches('p_atum')).length).toBe(0);
    expect((await h.db.products.get('p_atum'))?.deletedAt).not.toBeNull();

    const toast = await screen.findByTestId('undo-toast');
    expect(screen.getAllByTestId('undo-toast')).toHaveLength(1);
    expect(toast).toHaveAttribute('role', 'status');
    expect(toast).toHaveAttribute('aria-live', 'polite');
    expect(toast).toHaveTextContent('Deleted Atum em azeite 120 g');
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByTestId('undo-toast')).toBeNull());
    expect((await h.db.products.get('p_atum'))?.deletedAt).toBeNull();
    expect((await liveBatches('p_atum')).map((b) => [b.id, b.quantity])).toEqual([['b_atum', 10]]);
  });

  it('a failed delete closes the sheet and says so; nothing is deleted and the screen stays', async () => {
    fireEvent.click(await openEdit('p_atum', 'Atum em azeite 120 g'));
    vi.spyOn(dataOps, 'deleteProduct').mockRejectedValueOnce(new Error('quota'));
    fireEvent.click(screen.getByTestId('item-delete-yes'));
    expect(await screen.findByText('Could not save. Free some space and try again.')).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
    expect((await h.db.products.get('p_atum'))?.deletedAt).toBeNull();
  });
});

describe('kcal per 100 g without a size (owner report, 26 Nov 2026)', () => {
  const K100 = 'Energy per 100 g or 100 ml (kcal)';

  beforeEach(async () => {
    await h.db.products.put(
      makeProduct('p_tostas', {
        name: 'Tostas de trigo',
        brand: 'Continente',
        barcode: '5601312178866',
        categoryId: 'cat_food',
        source: 'off',
        kcalPer100: 389,
        kcalBasis: 'g',
        needsDetails: 1,
        usualLocationId: 'loc_pantry',
      }),
    );
    await h.db.batches.put(
      makeBatch('b_tostas', {
        productId: 'p_tostas',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate: '2027-11-30',
        expiryPrecision: 'day',
      }),
    );
  });

  async function editTostas() {
    open('p_tostas');
    fireEvent.click(await screen.findByTestId('item-edit'));
    return screen.findByTestId('edit-form');
  }

  it('names the weight, not the kcal, as what is missing, and links to it', async () => {
    open('p_tostas');
    await screen.findByRole('heading', { name: 'Tostas de trigo' });
    expect(tile('counted').getByText('Not counted')).toBeInTheDocument();
    expect(tile('counted').getByText('add the weight in Edit')).toBeInTheDocument();
    expect(screen.queryByText('add the kcal in Edit')).not.toBeInTheDocument();
    expect(screen.getByTestId('counts-fix')).toHaveTextContent('Add the weight to count it');

    // The tile opens Edit on "Weight of one", with the reason under the kcal per 100 g.
    fireEvent.click(screen.getByTestId('tile-counted'));
    const form = await screen.findByTestId('edit-form');
    const weight = within(form).getByLabelText('Weight of one');
    await waitFor(() => expect(weight).toHaveFocus());
    expect(
      within(form).getByText('To count it, add the weight of one above, or the energy of one instead.'),
    ).toBeInTheDocument();

    fireEvent.change(weight, { target: { value: '250 g' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    await waitFor(() => expect(screen.queryByTestId('edit-form')).not.toBeInTheDocument());
    // 389 kcal per 100 g × 250 g = 972.5, rounded to 973 kcal (§8.2).
    await waitFor(() => expect(tile('counted').getByText('973')).toBeInTheDocument());
    expect(await services.repositories.products.get('p_tostas')).toMatchObject({ massG: 250, needsDetails: 0 });
  });

  it('the details row "Add the weight to count it" opens Edit on the weight too', async () => {
    open('p_tostas');
    fireEvent.click(await screen.findByTestId('counts-fix'));
    const form = await screen.findByTestId('edit-form');
    await waitFor(() => expect(within(form).getByLabelText('Weight of one')).toHaveFocus());
  });

  it('Save works where HTMLFormElement.requestSubmit does not exist (iOS 15 WebKit)', async () => {
    const original = HTMLFormElement.prototype.requestSubmit;
    // @ts-expect-error: WebKit before iOS 16 has no requestSubmit.
    delete HTMLFormElement.prototype.requestSubmit;
    try {
      const form = await editTostas();
      fireEvent.change(within(form).getByLabelText(K100), { target: { value: '390' } });
      fireEvent.click(screen.getByTestId('edit-save'));
      await waitFor(() => expect(screen.queryByTestId('edit-form')).not.toBeInTheDocument());
      expect((await services.repositories.products.get('p_tostas'))?.kcalPer100).toBe(390);
    } finally {
      HTMLFormElement.prototype.requestSubmit = original;
    }
  });

  it('accepts the decimal comma in both kcal fields (pt-PT keypad)', async () => {
    const form = await editTostas();
    fireEvent.change(within(form).getByLabelText(K100), { target: { value: '389,5' } });
    fireEvent.change(within(form).getByLabelText('Energy of one (kcal)'), { target: { value: '1 167,4' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    await waitFor(() => expect(screen.queryByTestId('edit-form')).not.toBeInTheDocument());
    expect(await services.repositories.products.get('p_tostas')).toMatchObject({
      kcalPer100: 389.5,
      kcalPerUnit: 1167,
      needsDetails: 0,
    });
    await waitFor(() => expect(tile('counted').getByText('1,167')).toBeInTheDocument());
  });

  it('switching to per 100 ml asks for the volume; clearing the basis is an inline error', async () => {
    const form = await editTostas();
    fireEvent.change(within(form).getByLabelText('Per 100', { exact: true }), { target: { value: 'ml' } });
    expect(
      within(form).getByText('To count it, add the volume of one above, or the energy of one instead.'),
    ).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Per 100', { exact: true }), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    const basis = within(form).getByLabelText('Per 100', { exact: true });
    expect(await within(form).findByText('Choose per 100 g or per 100 ml.')).toBeInTheDocument();
    expect(basis).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(basis).toHaveFocus());
  });

  it('a write-path rule with no message of its own shows under its field, never nothing', async () => {
    // The usual place points to a location that no longer exists: only the write path checks it.
    const p = await h.db.products.get('p_tostas');
    await h.db.products.put({ ...(p as NonNullable<typeof p>), usualLocationId: 'loc_gone' });
    const form = await editTostas();
    fireEvent.change(within(form).getByLabelText('Weight of one'), { target: { value: '250' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    expect(await within(form).findByText('Check this field.')).toBeInTheDocument();
    expect(within(form).getByLabelText('Usual place')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('edit-form')).toBeInTheDocument();
  });

  it('an unexpected error while saving is reported in the sheet, not swallowed', async () => {
    vi.spyOn(services.repositories.products, 'update').mockRejectedValue(new TypeError('boom'));
    const form = await editTostas();
    fireEvent.change(within(form).getByLabelText('Weight of one'), { target: { value: '250' } });
    fireEvent.click(screen.getByTestId('edit-save'));
    expect(await within(form).findByTestId('save-error')).toHaveTextContent(
      'Could not save. Free some space and try again.',
    );
  });
});

describe('batch edit merges on collision (§8.6 rule 7)', () => {
  it('moving the Pantry batch to the Garage with the same month merges 6 + 12 = 18, and Undo splits it again', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    fireEvent.click(rows[0] as HTMLElement);
    const sheet = await screen.findByTestId('batch-save');
    const form = sheet.closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Month'), { target: { value: '2027-11' } });
    fireEvent.change(within(form).getByLabelText('Location'), { target: { value: 'loc_garage' } });
    fireEvent.click(within(form).getByTestId('batch-save'));

    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Joined into your Garage batch (Nov 2027)');
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(1));
    expect((await liveBatches('p_agua15'))[0]?.quantity).toBe(18);
    await waitFor(() => expect(screen.getAllByTestId('batch-row')).toHaveLength(1));

    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(2));
    const quantities = (await liveBatches('p_agua15')).map((b) => b.quantity).sort((a, b) => a - b);
    expect(quantities).toEqual([6, 12]);
  });

  it('a different date or place makes no merge: only the place changes', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    fireEvent.click(rows[1] as HTMLElement);
    const form = (await screen.findByTestId('batch-save')).closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Location'), { target: { value: 'loc_go_bag' } });
    fireEvent.click(within(form).getByTestId('batch-save'));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('Moved to Go bag');
    expect(await liveBatches('p_agua15')).toHaveLength(2);
  });

  it('validates the quantity', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    fireEvent.click(rows[0] as HTMLElement);
    const form = (await screen.findByTestId('batch-save')).closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Quantity'), { target: { value: '0' } });
    fireEvent.click(within(form).getByTestId('batch-save'));
    expect(await within(form).findByText('Enter a whole number, 1 or more.')).toBeInTheDocument();
  });

  it('Remove batch asks first, then removes with an Undo', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    fireEvent.click(rows[0] as HTMLElement);
    fireEvent.click(await screen.findByTestId('batch-remove'));
    fireEvent.click(await screen.findByTestId('batch-remove-yes'));
    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Removed the Pantry batch');
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(1));
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(2));
  });

  it('self-filled water: "Refilled today" gives the containers today as their fill date', async () => {
    open('p_jerrican');
    const rows = await screen.findAllByTestId('batch-row');
    expect(within(rows[0] as HTMLElement).getByTestId('batch-meta')).toHaveTextContent('Refill by 12 Dec 2026');
    expect(within(rows[0] as HTMLElement).getByText('Filled 12 Jun 2026')).toBeInTheDocument();
    fireEvent.click(rows[0] as HTMLElement);
    fireEvent.click(await screen.findByTestId('batch-refill'));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('Marked as refilled today');
    await waitFor(async () => expect((await liveBatches('p_jerrican'))[0]?.filledOn).toBe('2026-11-24'));
  });
});

describe('rows that do not apply are hidden', () => {
  it('water has no energy and no kcal anywhere; food shows its kcal', async () => {
    const view = open('p_agua15');
    await screen.findByRole('heading', { name: 'Água mineral 1.5 L' });
    expect(screen.getByTestId('details')).toHaveTextContent('Counts toward');
    expect(screen.getByTestId('details')).toHaveTextContent('Water · 1.5 L each');
    expect(screen.getByTestId('details')).toHaveTextContent('Sealed water uses the date on the label');
    expect(screen.getByTestId('details')).toHaveTextContent('5601045300150');
    expect(screen.queryByTestId('energy-row')).not.toBeInTheDocument();
    expect(view.container.textContent).not.toContain('kcal');
  });

  it('water with kcal on its label still shows no energy row', async () => {
    await services.repositories.products.update('p_agua15', { kcalPer100: 0, kcalBasis: 'ml' });
    open('p_agua15');
    await screen.findByRole('heading', { name: 'Água mineral 1.5 L' });
    expect(screen.queryByTestId('energy-row')).not.toBeInTheDocument();
  });

  it('food with kcal per 100 g shows the energy row; no barcode row without a barcode', async () => {
    await services.repositories.products.update('p_atum', { kcalPer100: 192, kcalBasis: 'g' });
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(screen.getByTestId('energy-row')).toHaveTextContent('192 kcal per 100 g');
    expect(screen.getByTestId('details')).toHaveTextContent('Food · 230 kcal each');
    expect(screen.getByTestId('details')).not.toHaveTextContent('Barcode');
    expect(screen.queryByTestId('notes')).not.toBeInTheDocument();
  });

  it('shows the Checklist item of a product that satisfies a line', async () => {
    await services.repositories.settings.update({ countryPresetId: 'pt' });
    await services.repositories.products.update('p_lanterna', { essentialId: 'torch' });
    open('p_lanterna');
    await screen.findByRole('heading', { name: 'Lanterna' });
    expect(screen.getByTestId('checklist-row')).toHaveTextContent('Checklist item');
    expect(screen.getByTestId('checklist-row')).toHaveTextContent('Torch');
    expect(screen.getByTestId('details')).toHaveTextContent('Essentials checklist');
  });
});

describe('Open Food Facts line', () => {
  it('shows the attribution when source is off, with a link to Open Food Facts', async () => {
    open('p_agua15');
    const line = await screen.findByTestId('off-attribution');
    expect(line).toHaveTextContent('Product name from Open Food Facts, saved on this device.');
    fireEvent.click(within(line).getByRole('button', { name: 'Open Food Facts' }));
    expect(services.platform.calls.opened).toContain('https://world.openfoodfacts.org');
  });

  it('is absent for a hand-named product', async () => {
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(screen.queryByTestId('off-attribution')).not.toBeInTheDocument();
  });
});

describe('suggestion card (§10.2.5)', () => {
  const entry: ScanCacheEntry = {
    barcode: '5601234567890',
    status: 'found',
    fetchedAt: '2026-11-20T10:00:00.000Z',
    name: 'Atum Bom em azeite 120 g',
    brand: 'Bom Peixe',
    quantityText: '120 g',
    volumeMl: null,
    massG: 120,
    kcalPer100: 192,
    kcalBasis: 'g',
    categoryHint: 'cat_food',
    lang: 'pt',
  };

  beforeEach(async () => {
    await scanCacheRepository.put(entry);
    await services.repositories.products.update('p_atum', {
      barcode: entry.barcode,
      massG: 100,
      suggestionState: 'available',
    });
  });

  it('shows what was found, the name unticked; Use these fills only what is ticked', async () => {
    open('p_atum');
    const card = await screen.findByTestId('suggestion-card');
    expect(card).toHaveTextContent('Details found for this barcode');
    const boxes = within(card).getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes).toHaveLength(4);
    const byLabel = (label: string) =>
      within(card).getByText(label).closest('label')?.querySelector('input') as HTMLInputElement;
    expect(byLabel('Name').checked).toBe(false);
    expect(byLabel('Brand').checked).toBe(true);
    // label-check.md §3.5: the weight and the kcal were typed on this phone, so they are not
    // replaced by default, and the card says what was typed.
    expect(byLabel('Size').checked).toBe(false);
    expect(card).toHaveTextContent('120 g · you entered 100 g');
    expect(byLabel('Energy').checked).toBe(false);

    fireEvent.click(byLabel('Size'));
    fireEvent.click(within(card).getByRole('button', { name: 'Use these' }));
    await waitFor(() => expect(screen.queryByTestId('suggestion-card')).not.toBeInTheDocument());
    const saved = await services.repositories.products.get('p_atum');
    expect(saved).toMatchObject({
      name: 'Atum em azeite 120 g',
      brand: 'Bom Peixe',
      massG: 120,
      kcalPer100: null,
      suggestionState: 'applied',
    });
  });

  it('Dismiss keeps the product as it is', async () => {
    open('p_atum');
    const card = await screen.findByTestId('suggestion-card');
    fireEvent.click(within(card).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByTestId('suggestion-card')).not.toBeInTheDocument());
    expect(await services.repositories.products.get('p_atum')).toMatchObject({
      name: 'Atum em azeite 120 g',
      massG: 100,
      brand: null,
      suggestionState: 'dismissed',
    });
  });

  it('is not shown without a suggestion', async () => {
    await services.repositories.products.update('p_atum', { suggestionState: 'none' });
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(screen.queryByTestId('suggestion-card')).not.toBeInTheDocument();
  });
});

describe('History (§4.8) and S8', () => {
  it('S8: no history, no History group', async () => {
    open('p_atum');
    await screen.findByRole('heading', { name: 'Atum em azeite 120 g' });
    expect(screen.queryByTestId('history')).not.toBeInTheDocument();
    expect(screen.queryByText('History')).not.toBeInTheDocument();
  });

  it('lists what happened newest first: used, then moved', async () => {
    open('p_agua15');
    fireEvent.click(await screen.findByRole('button', { name: 'Use 1 bottle' }));
    await screen.findByTestId('undo-toast');
    const rows = await screen.findAllByTestId('history-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Used 1 bottle');
    expect(rows[0]).toHaveTextContent('From the Pantry batch');
    expect(rows[0]).toHaveTextContent('24 Nov 2026');

    h.clock.advance(60_000);
    await act(async () => {
      const [garage] = (await liveBatches('p_agua15')).filter((b) => b.locationId === 'loc_garage');
      await dataOps.moveBatch((garage as { id: string }).id, 'loc_go_bag');
    });
    const historyRows = screen.getAllByTestId('history-row');
    expect(historyRows[0]).toHaveTextContent('Used 1 bottle');
  });
});

describe('S7 and missing items', () => {
  it('S7: a product with no batch shows 0, no Use card and the Add batch row', async () => {
    await services.repositories.products.put(
      makeProduct('p_placeholder', { name: 'Rádio a pilhas', categoryId: 'cat_light_power', unit: 'unit' }),
    );
    open('p_placeholder');
    await screen.findByRole('heading', { name: 'Rádio a pilhas' });
    expect(tile('quantity').getByText('0')).toBeInTheDocument();
    expect(tile('expiry').getByText('—')).toBeInTheDocument();
    expect(screen.queryByTestId('use-button')).not.toBeInTheDocument();
    expect(screen.getByText('Batches · 0')).toBeInTheDocument();
    expect(screen.queryByTestId('history')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add-batch'));
    expect(onAddBatch).toHaveBeenCalledWith('p_placeholder');
  });

  it('Add batch opens the add flow as known: /add?productId=…', async () => {
    expect(addBatchPath('p_atum')).toBe('/add?productId=p_atum');
    open('p_atum');
    fireEvent.click(await screen.findByTestId('add-batch'));
    expect(onAddBatch).toHaveBeenCalledWith('p_atum');
  });

  it('a product that does not exist says so, and Back works', async () => {
    open('nope');
    await screen.findByText('This item is not here any more');
    fireEvent.click(screen.getByRole('button', { name: 'Back to Inventory' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('Portuguese (pt-PT)', () => {
  it('uses pt-PT strings and number formats', async () => {
    await setLanguage('pt-PT');
    open('p_agua15');
    await screen.findByRole('heading', { name: 'Água mineral 1.5 L' });
    expect(screen.getByText('Água · garrafa selada')).toBeInTheDocument();
    expect(tile('counted').getByText('2,7 dias de água')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usar 1 garrafa' })).toBeInTheDocument();
    expect(screen.getByText('Lotes · 2 datas')).toBeInTheDocument();
    expect(screen.getByText('Usar primeiro')).toBeInTheDocument();
    expect(screen.getByTestId('use-helper')).toHaveTextContent(
      'Tirado primeiro do lote mais antigo: Despensa, validade 31 mar. 2027.',
    );
  });
});
