// SPDX-License-Identifier: GPL-3.0-only
// The shopping list screens (docs/design/shopping-list.md SL 6 to SL 8, SL 14; SL 16 "Component") on
// Appendix A with the Portugal preset: the plan list and its sections, ticks as checkboxes with an
// announcement, a line's pack sizes and "Not this trip" with Undo, adding an item, share as text, shop
// mode with the screen kept on (and released), and "Add what you bought".
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { replaceAll } from '../../../data/dump';
import { setShoppingMeta } from '../../../data/operations';
import { initI18n, loadNamespaces } from '../../../i18n';
import { createFakeServices } from '../../../services/services.fake';
import type { FakePlatform } from '../../../services/platform/platform.fake';
import { sampleData, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { BoughtScreen } from './BoughtScreen';
import { ShoppingScreen } from './ShoppingScreen';

let h: Harness;
let platform: FakePlatform;
const onNavigate = vi.fn();
const onBack = vi.fn();

beforeAll(async () => {
  // Dates follow the device locale when it matches the language (14.4): pin en-GB.
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  await initI18n('en');
  await loadNamespaces(['shopping', 'essentials']);
  setAppMode('ios');
});

beforeEach(async () => {
  h = await setupData();
  const data = sampleData();
  data.settings = data.settings.map((s) => ({ ...s, countryPresetId: 'pt' }));
  await replaceAll(data);
  onNavigate.mockReset();
  onBack.mockReset();
});

afterEach(() => cleanup());

function Screen({ initial = '' }: { initial?: string }) {
  const [search, setSearch] = useState(initial);
  return (
    <ShoppingScreen
      search={search}
      setQuery={(patch) => {
        const params = new URLSearchParams(search);
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) continue;
          if (v === null) params.delete(k);
          else params.set(k, v);
        }
        setSearch(params.toString() ? `?${params.toString()}` : '');
      }}
      onNavigate={onNavigate}
      onBack={onBack}
    />
  );
}

function show(initial = '') {
  const services = createFakeServices(h.clock, { platform: { online: false } });
  platform = services.platform as FakePlatform;
  return render(
    <ServicesProvider services={services}>
      <Screen initial={initial} />
    </ServicesProvider>,
  );
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('the list (artboard 133)', () => {
  it('shows the head, the sections in plan order and each line as a tick plus the line', async () => {
    show();
    expect(await screen.findByRole('heading', { level: 1, name: 'Shopping list' })).toBeInTheDocument();
    await waitFor(() => expect(text(screen.getByTestId('shopping-count'))).toBe('11 to buy · follows your stock'));
    const sections = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(sections).toEqual(['Added by you', 'To reach 7 days', 'Replace', 'Essentials']);
    const water = screen.getByTestId('line-water_home');
    expect(text(water)).toBe('Água mineral 1.5 LWater · 17.5 L short12bottles');
    const tick = within(water).getByRole('checkbox', { name: 'Água mineral 1.5 L, 12 bottles' });
    expect(tick).toHaveAttribute('aria-checked', 'false');
    expect(text(screen.getByTestId('line-rep_p_paracetamol'))).toContain('Expired 24 days ago');
    expect(text(screen.getByTestId('line-ess_radio'))).toBe('RadioChecklist1unit');
    expect(text(screen.getByTestId('shopping-not-to-buy'))).toContain('Change of clothes');
  });

  it('a tick is saved at once, moves the line to "In the basket" and is announced', async () => {
    show();
    const tick = await screen.findByRole('checkbox', { name: 'Água mineral 1.5 L, 12 bottles' });
    await act(async () => fireEvent.click(tick));
    await waitFor(() => expect(within(screen.getByTestId('section-basket')).getByTestId('line-water_home')).toBeInTheDocument());
    expect(await h.db.shoppingItems.get('water_home')).toMatchObject({ checkedAt: h.clock.now() });
    expect(screen.getByTestId('shopping-announce')).toHaveTextContent('Água mineral 1.5 L, in the basket. 10 left.');
    expect(screen.getByTestId('shopping-bought')).toHaveTextContent('Add what I bought (1)');
  });

  it('details: pack sizes as a radio group, the choice is saved; Not this trip with Undo', async () => {
    show('?line=water_home');
    const sheet = await screen.findByRole('dialog', { name: 'Water to buy' });
    const options = within(sheet).getAllByRole('radio');
    expect(options.map(text)).toEqual([
      '12 bottles of Água mineral 1.5 L17.5 ÷ 1.5 = 11.7, rounded up · what you stock most18 L',
      '4 bottles of Água 5 L (garrafão)17.5 ÷ 5 = 3.5, rounded up20 L',
      '35 bottles of Água 0.5 L17.5 ÷ 0.5 = 3517.5 L',
      'Any waterThe line reads “17.5 L”17.5 L',
    ]);
    expect(options[0]).toHaveAttribute('aria-checked', 'true');
    await act(async () => fireEvent.click(options[1] as HTMLElement));
    await waitFor(() => expect(text(screen.getByTestId('line-water_home'))).toContain('4bottles'));
    await act(async () => fireEvent.click(within(sheet).getByTestId('line-not-this-trip')));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('undo-toast')).toHaveTextContent('Água 5 L (garrafão) left out this trip');
    expect(await screen.findByTestId('left-out-toggle')).toHaveTextContent('Show (1)');
    await act(async () => fireEvent.click(within(screen.getByTestId('undo-toast')).getByRole('button', { name: 'Undo' })));
    await waitFor(() => expect(screen.queryByTestId('left-out-toggle')).toBeNull());
  });

  it('adds an item by name, offers inventory matches, "Add and write another" keeps the sheet', async () => {
    show();
    fireEvent.click(await screen.findByTestId('shopping-add'));
    const sheet = await screen.findByRole('dialog', { name: 'Add to the list' });
    fireEvent.click(within(sheet).getByTestId('add-item-submit'));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent("Type the item's name");
    fireEvent.change(within(sheet).getByTestId('add-item-name'), { target: { value: 'pilhas' } });
    expect(within(sheet).getByTestId('add-item-matches')).toHaveTextContent('Pilhas AA');
    expect(within(sheet).getByTestId('add-item-aisle')).toHaveValue('cat_light_power');
    fireEvent.change(within(sheet).getByTestId('add-item-name'), { target: { value: 'Sacos do lixo 50 L' } });
    await act(async () => fireEvent.click(within(sheet).getByTestId('add-item-another')));
    await waitFor(() => expect(within(sheet).getByTestId('add-item-name')).toHaveValue(''));
    expect(screen.getByRole('dialog', { name: 'Add to the list' })).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByTestId('section-yours')).getByText('Sacos do lixo 50 L')).toBeInTheDocument());
  });

  it('share as text: the list in shop order, plain lines', async () => {
    show();
    fireEvent.click(await screen.findByTestId('shopping-share'));
    const sheet = await screen.findByRole('dialog', { name: 'Share or print' });
    expect(within(sheet).getByTestId('share-preview').textContent).toMatch(/^Shopping list, 24 Nov 2026\n\nWATER\n- 12 × Água mineral 1\.5 L\n\nFOOD\n- 2 × Arroz agulha 1 kg/);
    await act(async () => fireEvent.click(within(sheet).getByTestId('share-text')));
    expect(platform.calls.sharedText[0]).toContain('MEDICINE & FIRST AID\n- 20 × Paracetamol 500 mg');
  });
});

describe('in the shop (artboard 136)', () => {
  it('the whole row is the checkbox; the screen is kept on while the mode is on and released after', async () => {
    await setShoppingMeta({ mode: 'shop' });
    show();
    expect(await screen.findByTestId('shop-left')).toHaveTextContent('11 left');
    await waitFor(() => expect(screen.getByTestId('shop-awake')).toHaveTextContent('Screen stays on'));
    expect(platform.calls.keepAwake).toEqual([true]);
    const row = screen.getByRole('checkbox', { name: 'Arroz agulha 1 kg, 2 packs' });
    expect(row.tagName).toBe('BUTTON');
    await act(async () => fireEvent.click(row));
    await waitFor(() => expect(screen.getByTestId('shop-progress')).toHaveTextContent('1 of 11 in the basket'));
    expect(within(screen.getByTestId('shop-basket')).getByRole('checkbox', { name: 'Arroz agulha 1 kg, 2 packs' })).toHaveAttribute('aria-checked', 'true');
    // Pause releases, resume asks again.
    act(() => platform.emitPause());
    expect(platform.calls.keepAwake.at(-1)).toBe(false);
    await act(async () => platform.emitResume());
    await waitFor(() => expect(platform.calls.keepAwake.at(-1)).toBe(true));
    await act(async () => fireEvent.click(screen.getByTestId('shop-done')));
    await waitFor(() => expect(screen.getByTestId('shopping')).toHaveAttribute('data-mode', 'plan'));
    expect(platform.calls.keepAwake.at(-1)).toBe(false);
  });

  it('where the screen cannot be kept on, nothing is said', async () => {
    await setShoppingMeta({ mode: 'shop' });
    const services = createFakeServices(h.clock, { platform: { keepAwake: false } });
    render(
      <ServicesProvider services={services}>
        <Screen />
      </ServicesProvider>,
    );
    await screen.findByTestId('shop-left');
    await waitFor(() => expect((services.platform as FakePlatform).calls.keepAwake).toEqual([true]));
    expect(screen.queryByTestId('shop-awake')).toBeNull();
  });
});

describe('add what you bought (artboard 137)', () => {
  it('lists the ticked lines in shop order with what each will ask; a line opens its add flow', async () => {
    const services = createFakeServices(h.clock, { platform: { online: false } });
    render(
      <ServicesProvider services={services}>
        <Screen />
      </ServicesProvider>,
    );
    await screen.findByTestId('line-water_home');
    for (const name of ['Paracetamol 500 mg, 20 tablets', 'Água mineral 1.5 L, 12 bottles', 'Radio, 1 unit']) {
      await act(async () => fireEvent.click(await screen.findByRole('checkbox', { name })));
    }
    cleanup();
    render(
      <ServicesProvider services={services}>
        <BoughtScreen onNavigate={onNavigate} onBack={onBack} />
      </ServicesProvider>,
    );
    const queue = await screen.findByTestId('bought-queue');
    await waitFor(() => expect(within(queue).getAllByRole('button', { name: /Take/ })).toHaveLength(3));
    expect(text(queue)).toContain('Água mineral 1.5 LAsks the expiry date12bottles');
    expect(text(queue)).toContain('Paracetamol 500 mgAsks the date, removes the expired batch20tablets');
    expect(text(queue)).toContain('RadioNew item: name it or scan it1unit');
    fireEvent.click(screen.getByTestId('bought-start'));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('/add?productId=p_agua15&shopping=water_home&quantity=12'));
  });
});
