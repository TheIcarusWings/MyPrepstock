// SPDX-License-Identifier: GPL-3.0-only
// UI tests of the add flow (docs/architecture.md 19 T16) on the canvas sample household (Appendix A,
// 24 Nov 2026): the saved lines of 8.6, the cover line, the usual-place question, unknown and
// manual products, self-filled water, single-tap advance, Android back and reduced motion.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingLookupsRepository, productsRepository } from '../../../data/repositories';
import { initI18n, setLanguage } from '../../../i18n';
import type { FakeNotificationOptions } from '../../../services/notifications/backend.fake';
import { NATIVE_CAPABILITIES } from '../../../services/platform/platform.native';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { AddFlow, type AddEntry } from './AddFlow';
import { prePermissionFor } from './prePermission';

let h: Harness;
let services: FakeServices;
const onLeave = vi.fn();
const onClose = vi.fn();
const onScanNext = vi.fn();

const AGUA = '5601045300150';

beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});

beforeEach(async () => {
  h = await setupData();
  await loadSample();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  onLeave.mockReset();
  onClose.mockReset();
  onScanNext.mockReset();
});

afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await setLanguage('en');
});

function open(
  entry: AddEntry,
  options: { online?: boolean; native?: boolean; notifications?: FakeNotificationOptions } = {},
) {
  services = createFakeServices(h.clock, {
    platform: {
      online: options.online ?? true,
      ...(options.native ? { platform: 'ios' as const, capabilities: NATIVE_CAPABILITIES.ios } : {}),
    },
    notifications: options.notifications,
  });
  return render(
    <ServicesProvider services={services}>
      <AddFlow entry={entry} onLeave={onLeave} onClose={onClose} onScanNext={onScanNext} />
    </ServicesProvider>,
  );
}

const tid = (id: string) => screen.findByTestId(id);
const click = async (id: string) => fireEvent.click(await tid(id));
const step = () => screen.getByTestId('add-flow').getAttribute('data-step');
const waitStep = (name: string) => waitFor(() => expect(step()).toBe(name));
const text = (id: string) => screen.getByTestId(id).textContent;

/**
 * "Yes, add more" on the found sheet, then "Looks right" on the label check (docs/design/
 * label-check.md §3.1): the sample products were saved before the check existed, so a known food,
 * water or pet-food product shows the check once.
 */
async function foundNext() {
  await click('found-next');
  await waitFor(() => expect(['chk', 'exp']).toContain(step()));
  if (step() === 'chk') await click('chk-looks-right');
}

/** Known Água: found, Nov 2027 (grid; 2027 is the pager's first year), 12 bottles. */
async function knownToQuantity(opts: { exact?: number | null } = {}) {
  open({ type: 'barcode', barcode: AGUA });
  await foundNext();
  await waitStep('exp');
  if (opts.exact !== undefined && opts.exact !== null) await click('exact-toggle');
  await click('month-11');
  if (opts.exact !== undefined && opts.exact !== null) {
    await waitStep('day');
    await click(`day-${opts.exact}`);
  }
  await waitStep('qty');
  await click('pack-12');
}

async function finishQuantity() {
  await click('qty-done');
  await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());
}

describe('known product (8.6, 9.7)', () => {
  it('shows the found sheet from this phone, then Nov 2027 merges 12 → 24 and the water target is met', async () => {
    open({ type: 'barcode', barcode: AGUA });
    await tid('found-next');
    const sheet = screen.getByTestId('add-sheet');
    const photo = sheet.querySelector('.mp-add__tile img');
    expect(photo).toHaveAttribute('data-photo', 'bottledWater'); // Product found: a 72 px photograph
    expect(photo).toHaveAttribute('width', '72');
    expect(photo).toHaveAttribute('alt', '');
    expect(within(sheet).getByText('Recognised from this phone · works offline')).toBeInTheDocument();
    expect(within(sheet).getByText('You have 2 batches · 18 bottles')).toBeInTheDocument();
    expect(
      within(sheet).getByText(/Kept as Water, in bottles, usually in the Garage\. We will only ask the date and how many\./),
    ).toBeInTheDocument();

    await foundNext();
    await waitStep('exp');
    await click('month-11');
    await waitStep('qty');
    await click('pack-12');
    await waitFor(() =>
      expect(text('qty-helper')).toBe('12 bottles = 18 L, about 1.8 days of water for your household.'),
    );
    await finishQuantity();

    expect(text('saved-name')).toBe('Água mineral 1.5 L');
    expect(text('saved-line')).toBe('12 bottles · Garage · Expires 30 Nov 2027');
    expect(text('saved-batch')).toBe('Added to your Garage batch (Nov 2027): 12 → 24 bottles');
    expect(text('saved-cover')).toBe('Water cover: 5.2 → 7.0 days');
    expect(text('saved-cover-sub')).toBe('70.5 L of 70 L. Your 7-day water target is met');
    // §13.3: the tick sits on the category's illustration tile (water → bottledWater).
    expect(screen.getByTestId('saved-art')).toHaveAttribute('data-illustration', 'bottledWater');
    // §10.8.3: success haptic on Saved.
    expect(services.platform.calls.haptics).toContain('success');
    // The save wrote one merged batch.
    const batches = (await h.db.batches.toArray()).filter((b) => b.productId === 'p_agua15' && b.deletedAt === null);
    expect(batches.map((b) => b.quantity).sort((a, b) => a - b)).toEqual([6, 24]);
  });

  it('an exact 30 Nov merges into the Nov 2027 batch', async () => {
    await knownToQuantity({ exact: 30 });
    await finishQuantity();
    expect(text('saved-batch')).toBe('Added to your Garage batch (Nov 2027): 12 → 24 bottles');
  });

  it('an exact 15 Nov does not merge: a new batch', async () => {
    await knownToQuantity({ exact: 15 });
    await finishQuantity();
    expect(text('saved-batch')).toBe('New batch · Garage · 15 Nov 2027');
    expect(text('saved-line')).toBe('12 bottles · Garage · Expires 15 Nov 2027');
  });

  it('a quick row answers in one tap: +1 yr is Nov 2027', async () => {
    open({ type: 'barcode', barcode: AGUA });
    await foundNext();
    expect(screen.getByTestId('quick-plus6')).toHaveTextContent('May 2027');
    expect(screen.getByTestId('quick-plus12')).toHaveTextContent('Nov 2027');
    expect(screen.getByTestId('quick-plus24')).toHaveTextContent('Nov 2028');
    await click('quick-plus12');
    await waitStep('qty');
  });

  it('Pantry through the Garage chip: a new batch, then the usual-place question; Yes updates the product', async () => {
    open({ type: 'barcode', barcode: AGUA });
    await foundNext();
    await waitStep('exp');
    // The usual place is a chip from the first answered step; tapping it reopens Location only.
    fireEvent.click(within(screen.getByTestId('summary-chips')).getByText('Garage'));
    await waitStep('loc');
    await click('loc-loc_pantry');
    await waitStep('exp');
    expect(within(screen.getByTestId('summary-chips')).getByText('Pantry')).toBeInTheDocument();
    await click('month-11');
    await waitStep('qty');
    await click('pack-12');
    await finishQuantity();

    expect(text('saved-batch')).toBe('New batch · Pantry · Nov 2027');
    expect(text('usual-question')).toContain('Make Pantry the usual place for Água mineral 1.5 L?');
    fireEvent.click(screen.getByTestId('usual-yes'));
    expect(await tid('usual-answer')).toHaveTextContent('Pantry is now the usual place for this product.');
    expect((await productsRepository.get('p_agua15'))?.usualLocationId).toBe('loc_pantry');
  });

  it('Not now keeps the usual place and says so', async () => {
    open({ type: 'barcode', barcode: AGUA });
    await foundNext();
    fireEvent.click(within(screen.getByTestId('summary-chips')).getByText('Garage'));
    await click('loc-loc_bathroom');
    await click('month-11');
    await click('pack-6');
    await finishQuantity();
    fireEvent.click(screen.getByTestId('usual-no'));
    expect(await tid('usual-answer')).toHaveTextContent('Garage stays the usual place.');
    expect((await productsRepository.get('p_agua15'))?.usualLocationId).toBe('loc_garage');
  });

  it('opens from "Add batch" with a product id and starts as known', async () => {
    open({ type: 'product', productId: 'p_atum' });
    await foundNext();
    await waitStep('exp');
    expect(screen.getByTestId('summary-chips')).toHaveTextContent('Atum em azeite 120 g');
  });
});

describe('a product we do not know', () => {
  it('online and not found: name, category, expiry, quantity, place; saved with unit "units"', async () => {
    open({ type: 'barcode', barcode: '5601009920143' });
    expect(await tid('nf-title')).toHaveTextContent('We don’t know this product yet');
    expect(screen.queryByTestId('nf-offline-chip')).not.toBeInTheDocument();
    expect(services.http.requests).toHaveLength(1);
    await click('nf-name-it');
    await waitStep('name');
    // Name needs the button, and the button needs a name (E3).
    expect(screen.getByTestId('add-continue')).toBeDisabled();
    fireEvent.change(screen.getByTestId('add-name'), { target: { value: 'Velas' } });
    expect(step()).toBe('name');
    await click('add-continue');
    await waitStep('cat');
    await click('cat-cat_tools_other');
    await waitStep('exp');
    await click('no-expiry');
    await waitStep('qty');
    expect(text('qty-helper')).toBe('You can change the unit under Add details.');
    expect(screen.getByText('unit')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('qty-plus'));
    await click('qty-done');
    await waitStep('loc');
    await click('loc-loc_pantry');
    await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());

    expect(text('saved-batch')).toBe('New product · first batch');
    expect(screen.getByTestId('add-saved')).toHaveTextContent('Barcode remembered on this phone');
    expect(text('saved-line')).toBe('2 units · Pantry · No expiry');
    const product = (await productsRepository.list()).find((p) => p.name === 'Velas');
    expect(product).toMatchObject({ unit: 'unit', barcode: '5601009920143', source: 'manual', categoryId: 'cat_tools_other' });
    // No usual-place question for a new product (8.7).
    expect(screen.queryByTestId('usual-question')).not.toBeInTheDocument();
  });

  it('offline: "New barcode, saved" with the Offline chip; the queued lookup learns the product', async () => {
    open({ type: 'barcode', barcode: '5601009920143' }, { online: false });
    expect(await tid('nf-title')).toHaveTextContent('New barcode, saved');
    expect(screen.getByTestId('nf-offline-chip')).toBeInTheDocument();
    expect(screen.getByTestId('nf-body')).toHaveTextContent('the name cannot be looked up without internet');
    expect(services.http.requests).toHaveLength(0);
    await click('nf-name-it');
    fireEvent.change(await tid('add-name'), { target: { value: 'Pilhas AAA' } });
    // The barcode stays visible as plain text beside the field.
    expect(screen.getByTestId('summary-chips')).toHaveTextContent('Barcode 5601009920143');
    await click('add-continue');
    await click('cat-cat_light_power');
    await click('no-expiry');
    await click('qty-done');
    await click('loc-loc_go_bag');
    await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());
    expect(screen.getByTestId('add-saved')).toHaveTextContent(
      'Barcode saved. Details are suggested when you are next online',
    );
    await waitFor(async () => {
      const pending = await pendingLookupsRepository.get('5601009920143');
      expect(pending?.productId).not.toBeNull();
    });
  });

  it('manual Water without a volume is not counted in water cover yet', async () => {
    open({ type: 'kind', kind: 'item' });
    fireEvent.change(await tid('add-name'), { target: { value: 'Água da torneira' } });
    await click('add-continue');
    await click('cat-cat_water');
    await click('chk-skip');
    await click('no-expiry');
    await click('qty-done');
    await click('loc-loc_pantry');
    await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());
    expect(text('saved-cover')).toBe('Not counted in water cover yet');
    expect(text('saved-cover-sub')).toBe('Add the volume under details and it will count');
    expect(text('saved-batch')).toBe('New product · first batch');
    expect(screen.getByTestId('add-saved')).toHaveTextContent('No barcode. Remembered by name');
  });

  it('Add details writes the volume, and the product then counts', async () => {
    open({ type: 'kind', kind: 'item' });
    fireEvent.change(await tid('add-name'), { target: { value: 'Água da torneira' } });
    await click('add-continue');
    await click('cat-cat_water');
    await click('chk-skip');
    await click('no-expiry');
    await click('qty-done');
    await click('loc-loc_pantry');
    await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('details-toggle'));
    fireEvent.change(await tid('details-volume'), { target: { value: '5 L' } });
    fireEvent.click(screen.getByTestId('details-save'));
    expect(await tid('details-saved')).toBeInTheDocument();
    const product = (await productsRepository.list()).find((p) => p.name === 'Água da torneira');
    expect(product).toMatchObject({ volumeMl: 5000, needsDetails: 0 });
  });
});

describe('self-filled water (8.8)', () => {
  it('2 × 10 L is 20 L and refill by 24 May 2027', async () => {
    open({ type: 'kind', kind: 'water' });
    const name = (await tid('add-name')) as HTMLInputElement;
    expect(name.value).toBe('Jerrican 10 L');
    await click('add-continue');
    await waitStep('exp');
    // Today, Yesterday, A week ago with their refill-by dates, and Another date.
    expect(screen.getByTestId('fill-today')).toHaveTextContent('Today · 24 Nov 2026');
    expect(screen.getByTestId('fill-today')).toHaveTextContent('refill by 24 May 2027');
    expect(screen.getByTestId('fill-yesterday')).toHaveTextContent('refill by 23 May 2027');
    expect(screen.getByTestId('fill-weekAgo')).toHaveTextContent('refill by 17 May 2027');
    expect(screen.getByTestId('fill-another')).toBeInTheDocument();
    await click('fill-today');
    await waitStep('qty');
    expect(screen.getByRole('heading', { name: 'How many containers?' })).toBeInTheDocument();
    await click('pack-2');
    await waitFor(() =>
      expect(text('qty-helper')).toBe('2 × 10 L = 20 L, about 2.0 days of water. Each container keeps its fill date.'),
    );
    await click('qty-done');
    await click('loc-loc_garage');
    await waitFor(() => expect(screen.getByTestId('add-saved')).toBeInTheDocument());
    expect(text('saved-line')).toBe('2 × 10 L jerrican · filled 24 Nov 2026 · refill by 24 May 2027');
    expect(screen.getByTestId('saved-art')).toHaveAttribute('data-illustration', 'waterTank');
    expect(screen.getByTestId('add-saved')).toHaveTextContent('Garage · each container keeps its fill date for rotation');
    expect(text('saved-cover')).toBe('Water cover: 5.2 → 7.2 days');
    expect(text('saved-cover-sub')).toBe('72.5 L of 70 L. Your 7-day water target is met');
  });

  it('the name follows the size until the user types; "Another date" takes past dates only', async () => {
    open({ type: 'kind', kind: 'water' });
    const name = (await tid('add-name')) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: '20 L' }));
    expect(name.value).toBe('Jerrican 20 L');
    fireEvent.change(name, { target: { value: 'Velas de água' } });
    fireEvent.click(screen.getByRole('button', { name: '5 L' }));
    expect(name.value).toBe('Velas de água');
    await click('add-continue');
    await click('fill-another');
    expect(screen.getByTestId('fill-date-input')).toHaveAttribute('max', '2026-11-24');
    fireEvent.change(screen.getByTestId('fill-date-input'), { target: { value: '2026-06-12' } });
    await waitStep('qty');
    expect(screen.getByTestId('summary-chips')).toHaveTextContent('Filled 12 Jun');
  });
});

describe('summary chips, back and motion', () => {
  it('a chip jumps to one step and returns to where the flow was', async () => {
    open({ type: 'kind', kind: 'item' });
    fireEvent.change(await tid('add-name'), { target: { value: 'Velas' } });
    await click('add-continue');
    await click('cat-cat_tools_other');
    await click('quick-plus6');
    await waitStep('qty');
    fireEvent.click(within(screen.getByTestId('summary-chips')).getByText('Velas'));
    await waitStep('name');
    fireEvent.change(screen.getByTestId('add-name'), { target: { value: 'Velas grandes' } });
    await click('add-continue');
    await waitStep('qty');
    expect(screen.getByTestId('summary-chips')).toHaveTextContent('Velas grandes');
    expect(screen.getByTestId('summary-chips')).toHaveTextContent('May 2027');
  });

  it('Android back is `back`, and the first step leaves the flow', async () => {
    open({ type: 'kind', kind: 'item' });
    fireEvent.change(await tid('add-name'), { target: { value: 'Velas' } });
    await click('add-continue');
    await waitStep('cat');
    act(() => {
      expect(services.platform.pressBack()).toBe(true);
    });
    await waitStep('name');
    act(() => {
      services.platform.pressBack();
    });
    await waitFor(() => expect(onLeave).toHaveBeenCalled());
  });

  it('Back and Start over buttons; "Not this?" starts a manual item', async () => {
    open({ type: 'barcode', barcode: AGUA });
    await click('found-not-this');
    await waitStep('name');
    expect(screen.getByTestId('add-name')).toHaveValue('');
    fireEvent.click(await tid('add-start-over'));
    await waitFor(() => expect(onLeave).toHaveBeenCalled());
  });

  it('Scan next and Done call back; Android back on Saved is Done', async () => {
    await knownToQuantity();
    await finishQuantity();
    fireEvent.click(screen.getByTestId('scan-next'));
    expect(onScanNext).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('saved-done'));
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => {
      services.platform.pressBack();
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('an invalid barcode leaves the flow without a request', async () => {
    open({ type: 'barcode', barcode: '12' });
    await waitFor(() => expect(onLeave).toHaveBeenCalled());
    expect(services.http.requests).toHaveLength(0);
  });

  it('Portuguese: the saved lines read in pt-PT', async () => {
    await setLanguage('pt-PT');
    await knownToQuantity();
    await finishQuantity();
    expect(text('saved-batch')).toBe('Juntado ao seu lote de Garagem (nov. 2027): 12 → 24 garrafas');
    expect(text('saved-cover')).toBe('Autonomia de água: 5,2 → 7,0 dias');
    expect(text('saved-cover-sub')).toBe('70,5 L de 70 L. A sua meta de 7 dias de água está cumprida');
  });

  it('honours reduced motion: every animation and transition sits in a no-preference media block', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/pages/add/add.css'), 'utf-8');
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/g, '');
    expect(css).toContain('prefers-reduced-motion: no-preference');
    expect(outside).not.toMatch(/\banimation\b|\btransition\b/);
  });
});

describe('the reminder ask after the first dated save (10.3.5, R4)', () => {
  /** Known Água, Nov 2027, 12 bottles, saved. */
  async function saveDated(options: Parameters<typeof open>[1] = {}) {
    open({ type: 'barcode', barcode: AGUA }, options);
    await foundNext();
    await waitStep('exp');
    await click('month-11');
    await waitStep('qty');
    await click('pack-12');
    await finishQuantity();
  }

  it('opens over Saved with the real notification for the item, once', async () => {
    await saveDated({ native: true });
    const sheet = await tid('prepermission-sheet');
    expect(within(sheet).getByRole('heading')).toHaveTextContent('Want a reminder before this expires?');
    // Garage batch, now 24 bottles, due 30 Nov 2027: the second (30-day) reminder is the example.
    expect(screen.getByTestId('prepermission-preview')).toHaveTextContent(
      'MyPrepstockExampleUse soon: Água mineral 1.5 L24 bottles in Garage expire in 30 days.',
    );
    expect(sheet).toHaveTextContent('90, 30 and 7 days before an item expires');
    expect(sheet).toHaveTextContent('Every 6 months, to review your kit');
    expect(sheet).toHaveTextContent('Nothing else. Created on this phone, no server');
    expect(sheet).toHaveTextContent('iOS asks you to confirm next. You can change this in Settings.');
    // Nothing was asked of the system yet.
    expect(services.notificationBackend.calls.requests).toBe(0);

    fireEvent.click(screen.getByTestId('prepermission-not-now'));
    await waitFor(() => expect(screen.queryByTestId('prepermission-sheet')).not.toBeInTheDocument());
    await waitFor(async () =>
      expect((await services.notifications.shouldShowPrePermission())).toBe(false),
    );
    expect(services.notificationBackend.calls.requests).toBe(0);
    cleanup();

    // A second dated save: no sheet.
    await saveDated({ native: true });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('prepermission-sheet')).not.toBeInTheDocument();
  });

  it('"Allow reminders" leads to the system prompt and turns reminders on', async () => {
    await saveDated({ native: true });
    fireEvent.click(await tid('prepermission-allow'));
    await waitFor(() => expect(services.notificationBackend.calls.requests).toBe(1));
    await waitFor(async () =>
      expect((await services.repositories.settings.get()).remindersEnabled).toBe(true),
    );
    await waitFor(() => expect(services.notificationBackend.pending.size).toBeGreaterThan(0));
  });

  it('Android back on the sheet is "Not now"', async () => {
    await saveDated({ native: true });
    await tid('prepermission-sheet');
    act(() => {
      services.platform.pressBack();
    });
    await waitFor(() => expect(screen.queryByTestId('prepermission-sheet')).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(async () =>
      expect((await services.notifications.shouldShowPrePermission())).toBe(false),
    );
  });

  it('is never shown on the PWA, nor when notifications are already refused', async () => {
    await saveDated();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('prepermission-sheet')).not.toBeInTheDocument();
    cleanup();
    await saveDated({ native: true, notifications: { permission: 'denied' } });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('prepermission-sheet')).not.toBeInTheDocument();
  });

  it('an undated save does not ask', async () => {
    const asked = vi.fn(async () => true);
    const ask = await prePermissionFor(
      { shouldShowPrePermission: asked, previewFor: async () => null },
      { firstDatedSave: false, batchId: 'b' },
      'expiry',
    );
    expect(ask).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});
