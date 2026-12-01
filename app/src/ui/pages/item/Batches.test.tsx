// SPDX-License-Identifier: GPL-3.0-only
// Batches and dates on the item screen (docs/design/label-check.md §6.2–§6.4; artboards 61–63): the
// rows lead with their date, "Batches · 2 dates", "Use" on a row with Undo, "Use from another batch",
// the batch edit's "Was …", the merge preview and "Save and join", and its Undo; plus the item
// screen's label check: sources, "Not checked yet", "Looks right" and "Fix this on Open Food Facts".
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../../../i18n';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { ItemDetail } from './ItemDetail';

vi.mock('@ionic/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ionic/react')>();
  return {
    ...actual,
    IonModal: ({ isOpen, children, ...rest }: { isOpen: boolean; children: ReactNode; 'data-testid'?: string }) =>
      isOpen ? <div data-testid={rest['data-testid']}>{children}</div> : null,
  };
});

let h: Harness;
let services: FakeServices;
beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});
beforeEach(async () => {
  h = await setupData();
  await loadSample();
  services = createFakeServices(h.clock);
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

const open = (productId: string) =>
  render(
    <ServicesProvider services={services}>
      <ItemDetail productId={productId} onBack={() => undefined} onAddBatch={() => undefined} onOpenProduct={() => undefined} onDeleted={() => undefined} />
    </ServicesProvider>,
  );
const liveBatches = async (productId: string) =>
  (await h.db.batches.where('productId').equals(productId).toArray()).filter((b) => b.deletedAt === null);

describe('batches by date (§6.4)', () => {
  it('rows lead with their date; the title counts the dates; the tile says "first of 2 dates"', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    expect(rows.map((r) => within(r).getByTestId('batch-date').textContent)).toEqual(['Mar 2027', 'Nov 2027']);
    expect(screen.getByText('Batches · 2 dates')).toBeInTheDocument();
    expect(screen.getByText('first of 2 dates')).toBeInTheDocument();
    expect(screen.getByText('Tap a batch to change its date, quantity or place.')).toBeInTheDocument();
  });
});

describe('use from a batch (§6.2)', () => {
  it('"Use" on a row takes one from that batch, says so, and Undo restores it', async () => {
    open('p_agua15');
    const buttons = await screen.findAllByTestId('batch-use-one');
    expect(buttons[1]).toHaveAccessibleName('Use 1 bottle from the Nov 2027 batch');
    fireEvent.click(buttons[1] as HTMLElement);
    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Used 1 bottle from the Nov 2027 batch');
    await waitFor(async () => expect((await h.db.batches.get('b_agua15_garage'))?.quantity).toBe(11));
    expect((await h.db.batches.get('b_agua15_pantry'))?.quantity).toBe(6);
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await h.db.batches.get('b_agua15_garage'))?.quantity).toBe(12));
  });

  it('"Use from another batch": oldest first, the note when a later one is chosen, the cap, the action', async () => {
    open('p_agua15');
    fireEvent.click(await screen.findByTestId('use-from-another'));
    const sheet = await screen.findByTestId('use-from-sheet');
    const options = within(sheet).getAllByRole('radio');
    expect(options[0]).toHaveAttribute('aria-checked', 'true');
    expect(options[0]).toHaveTextContent('Use first');
    expect(within(sheet).queryByTestId('use-from-older')).toBeNull();
    fireEvent.click(options[1] as HTMLElement);
    expect(within(sheet).getByTestId('use-from-older')).toHaveTextContent('The Mar 2027 bottles in the Pantry stay in stock.');
    const more = within(sheet).getByRole('button', { name: 'One more' });
    for (let i = 0; i < 20; i += 1) fireEvent.click(more);
    expect(within(sheet).getByTestId('use-from-confirm')).toHaveTextContent('Use 12 bottles from Nov 2027');
    fireEvent.click(within(sheet).getByTestId('use-from-confirm'));
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(1));
    expect((await liveBatches('p_agua15'))[0]?.id).toBe('b_agua15_pantry');
    // One batch left: nothing else to choose from.
    await waitFor(() => expect(screen.queryByTestId('use-from-another')).toBeNull());
  });

  it('the choice is not remembered: opened again, the oldest is chosen', async () => {
    open('p_agua15');
    fireEvent.click(await screen.findByTestId('use-from-another'));
    let sheet = await screen.findByTestId('use-from-sheet');
    fireEvent.click(within(sheet).getAllByRole('radio')[1] as HTMLElement);
    fireEvent.click(within(sheet).getByText('Cancel'));
    fireEvent.click(await screen.findByTestId('use-from-another'));
    sheet = await screen.findByTestId('use-from-sheet');
    expect(within(sheet).getAllByRole('radio')[0]).toHaveAttribute('aria-checked', 'true');
  });
});

describe('editing a batch (§6.3)', () => {
  it('a date and place that join another batch: preview, "Save and join · 18 bottles", joined toast, Undo', async () => {
    open('p_agua15');
    const rows = await screen.findAllByTestId('batch-row');
    fireEvent.click(rows[0] as HTMLElement);
    const form = (await screen.findByTestId('batch-save')).closest('form') as HTMLElement;
    expect(within(form).getByTestId('batch-save')).toHaveTextContent('Save');
    fireEvent.change(within(form).getByLabelText('Month'), { target: { value: '2027-11' } });
    expect(within(form).getByTestId('batch-was')).toHaveTextContent('Was Mar 2027.');
    expect(within(form).queryByTestId('batch-join-preview')).toBeNull();
    fireEvent.change(within(form).getByLabelText('Location'), { target: { value: 'loc_garage' } });
    const preview = within(form).getByTestId('batch-join-preview');
    expect(preview).toHaveTextContent('Saving joins two batches');
    expect(preview).toHaveTextContent('The Garage already has a Nov 2027 batch of 12 bottles. With these 6 bottles it becomes one batch of 18 bottles.');
    expect(within(form).getByTestId('batch-save')).toHaveTextContent('Save and join · 18 bottles');
    fireEvent.click(within(form).getByTestId('batch-save'));

    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Joined into your Garage batch (Nov 2027)');
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(1));
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await liveBatches('p_agua15')).toHaveLength(2));
    expect(await h.db.batches.get('b_agua15_pantry')).toMatchObject({ quantity: 6, locationId: 'loc_pantry', expiryDate: '2027-03-31' });
  });

  it('a date-only edit says "Batch updated" with Undo', async () => {
    open('p_atum');
    fireEvent.click((await screen.findAllByTestId('batch-row'))[0] as HTMLElement);
    const form = (await screen.findByTestId('batch-save')).closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Month'), { target: { value: '2029-12' } });
    fireEvent.click(within(form).getByTestId('batch-save'));
    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Batch updated');
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await h.db.batches.get('b_atum'))?.expiryDate).toBe('2029-09-30'));
  });
});

describe('the label check on the item screen (§3.6)', () => {
  it('sources, "Not checked yet", "Looks right", and the plain Open Food Facts link', async () => {
    open('p_agua15');
    expect(await screen.findByTestId('not-checked')).toHaveTextContent('Not checked yet');
    const card = screen.getByTestId('check-card');
    expect(within(card).getByTestId('chk-size')).toHaveTextContent('1.5 LFrom Open Food Facts');
    fireEvent.click(screen.getByTestId('label-fix-on-off'));
    expect(services.platform.calls.opened).toContain('https://world.openfoodfacts.org/product/5601045300150');
    fireEvent.click(screen.getByTestId('label-looks-right'));
    expect(await screen.findByTestId('label-foot')).toHaveTextContent('Checked by you on 24 Nov 2026');
    expect(screen.queryByTestId('not-checked')).toBeNull();
  });

  it('a number edited on the card applies at once and reads "Typed on this phone"', async () => {
    open('p_atum');
    fireEvent.click(await screen.findByTestId('chk-size'));
    fireEvent.change(screen.getByTestId('chk-input-size'), { target: { value: '130 g' } });
    fireEvent.click(screen.getByTestId('chk-done-size'));
    await waitFor(async () => expect((await h.db.products.get('p_atum'))?.massG).toBe(130));
    await waitFor(() => expect(screen.getByTestId('chk-size')).toHaveTextContent('130 gTyped on this phone'));
  });
});
