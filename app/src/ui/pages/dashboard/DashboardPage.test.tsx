// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard tab through the real App: start-up gate, live read models over fake-indexeddb, the
// sample household (dev seed) and the empty database, in both Ionic modes.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App from '../../../App';
import type { Language } from '../../../domain/types';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import { testBoot } from '../../../test/boot';
import { setAppMode, type AppMode } from '../../theme/mode';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  await setLanguage('en');
});

async function renderDashboard(
  mode: AppMode,
  options: { seed?: 'sample'; language?: Language; online?: boolean } = {},
) {
  setAppMode(mode);
  window.history.pushState({}, '', '/');
  const platform = createFakePlatform({ online: options.online ?? true });
  const { boot } = testBoot({ onboarded: true, ...(options.seed ? { seed: options.seed } : {}) });
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={boot} />);
  await screen.findByTestId('page-dashboard');
  // The dev seed brings its own settings (English); the language is switched afterwards.
  if (options.language) await act(() => setLanguage(options.language!));
  return platform;
}

const text = (el: HTMLElement) =>
  (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Dashboard page, sample household', () => {
  it('shows the numbers of the artboard in English', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    const headline = await screen.findByTestId('headline');
    expect(text(headline)).toBe('Covered for 5 days');
    expect(text(screen.getByTestId('limiting'))).toBe(
      'Water runs out first. Food would last 6 days.',
    );
    const water = screen.getByTestId('cover-water');
    expect(text(water)).toContain('5.2 days');
    expect(text(water)).toContain('52.5 L of 70 L');
    expect(text(water)).toContain('17.5 L short');
    const food = screen.getByTestId('cover-food');
    expect(text(food)).toContain('6.0 days');
    expect(text(food)).toContain('32,480 of 37,800 kcal');
    expect(text(food)).toContain('5,320 kcal short');
    expect(text(screen.getByTestId('cover-petfood-dog'))).toContain('3 kg at 250 g a day');
    expect(text(screen.getByTestId('cover-petfood-dog'))).toContain('12 days');
    expect(text(screen.getByTestId('gap-water'))).toContain('Add 17.5 L of water');
    expect(text(screen.getByTestId('gap-water'))).toContain('For example 12 bottles of 1.5 L');
    expect(text(screen.getByTestId('gap-food'))).toContain('Add 5,320 kcal of food');
    expect(screen.getAllByTestId('expiring-row')).toHaveLength(3);
    expect(text(screen.getByTestId('expiring-see-all'))).toBe('See all 8');
  });

  it('shows the numbers of the artboard in pt-PT', async () => {
    await renderDashboard('ios', { seed: 'sample', language: 'pt-PT' });
    const headline = await screen.findByTestId('headline');
    expect(text(headline)).toBe('Coberto para 5 dias');
    expect(text(screen.getByTestId('cover-water'))).toContain('5,2 dias');
    expect(text(screen.getByTestId('cover-food'))).toContain('32 480 de 37 800 kcal');
    expect(text(screen.getByTestId('cover-petfood-dog'))).toContain('3 kg a 250 g por dia');
    expect(text(screen.getByTestId('expiring-see-all'))).toBe('Ver os 8');
  });

  it('a gap row opens the add flow entry', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    fireEvent.click(await screen.findByTestId('gap-water'));
    // The add flow (T16) opens on its first question: an item named by hand.
    await screen.findByTestId('page-add');
    await waitFor(() => expect(window.location.pathname).toBe('/add'));
    expect(await screen.findByRole('heading', { name: 'What is it?' })).toBeInTheDocument();
  });

  it('essentials row follows the Portugal preset (14 lines) and never lists water or food', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    const row = await screen.findByTestId('gap-essentials');
    // The fixture links the first-aid kit, paracetamol (usual medication) and the torch to Portugal
    // preset lines: 3 of 14 are met. Water and food are unmet lines of the checklist but have their
    // own rows, so 9 are listed (radio, whistle and the phone power bank among them).
    expect(text(row)).toMatch(/^9 essentials missing\s?Personal hygiene products: 0 of 1 · /);
    expect(text(row)).toMatch(/Radio: 0 of 1 · Whistle: 0 of 1 · Phone power bank: 0 of 1 · /);
    expect(text(row)).toMatch(/Fire extinguisher: 0 of 1\s?3 of 14$/);
    expect(text(row)).not.toMatch(/water|food/i);
    expect(text(screen.getByTestId('gap-count'))).toBe('4 gaps');
    const rows = within(screen.getByTestId('gaps')).getAllByRole('link');
    expect(rows.map((el) => el.dataset['testid'])).toEqual([
      'gap-water',
      'gap-food',
      'gap-essentials',
      'gap-notCounted',
    ]);
  });

  it('"not counted" opens Inventory with "To complete only" on', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    fireEvent.click(await screen.findByTestId('gap-notCounted'));
    await screen.findByTestId('page-inventory');
    await waitFor(() => expect(screen.getByTestId('filter-count')).toHaveTextContent('1'));
    const found = await screen.findAllByTestId('inventory-row');
    expect(found.map((el) => el.dataset['productId']).sort()).toEqual(['p_barras', 'p_mel']);
  });

  it('"essentials missing" opens Inventory with the checklist items only', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    fireEvent.click(await screen.findByTestId('gap-essentials'));
    await screen.findByTestId('page-inventory');
    await waitFor(() => expect(screen.getByTestId('filter-count')).toHaveTextContent('1'));
    await waitFor(() => expect(screen.getAllByTestId('inventory-row')).toHaveLength(3));
  });

  it('"See all 8" opens the Expiring tab', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    fireEvent.click(await screen.findByTestId('expiring-see-all'));
    await screen.findByTestId('page-expiring');
    expect(window.location.pathname).toBe('/tabs/expiring');
  });
});

describe('Offline indicator (O1)', () => {
  it('is absent while online', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    await screen.findByTestId('headline');
    expect(screen.queryByTestId('offline-indicator')).toBeNull();
  });

  it('appears, quietly, only while offline, with the full sentence for assistive technology', async () => {
    const platform = await renderDashboard('ios', { seed: 'sample', online: false });
    await screen.findByTestId('headline');
    const indicator = screen.getByTestId('offline-indicator');
    expect(indicator).toHaveTextContent('Offline');
    expect(indicator).toHaveTextContent(
      'Offline. Everything works. Only new barcode lookups wait for a connection.',
    );
    expect(indicator).toHaveClass('mp-offline--quiet');
    // The page still shows everything: nothing here needs a connection.
    expect(text(screen.getByTestId('headline'))).toBe('Covered for 5 days');
    platform.setOnline(true);
    await waitFor(() => expect(screen.queryByTestId('offline-indicator')).toBeNull());
  });

  it('in Portuguese it reads "Sem ligação"', async () => {
    await renderDashboard('md', { seed: 'sample', online: false, language: 'pt-PT' });
    await screen.findByTestId('headline');
    expect(screen.getByTestId('offline-indicator')).toHaveTextContent('Sem ligação');
  });
});

describe('Dashboard page, nothing added yet (S1)', () => {
  it('shows the empty state; the checklist button creates the placeholders and opens the list', async () => {
    await renderDashboard('ios');
    const headline = await screen.findByTestId('headline');
    expect(text(headline)).toBe('Nothing added yet');
    expect(screen.getByText('0 of 7 days covered')).toBeInTheDocument();
    expect(screen.queryByTestId('coverage')).toBeNull();
    expect(text(screen.getByTestId('empty-targets'))).toContain('0 of 42 L');
    expect(text(screen.getByTestId('empty-targets'))).toContain('0 of 28,000 kcal');

    fireEvent.click(screen.getByTestId('empty-checklist'));
    // The list is the inventory tab filtered to the checklist items: the new placeholders.
    await screen.findByTestId('page-inventory');
    expect(window.location.pathname).toBe('/tabs/inventory');
    await waitFor(() => expect(screen.getByTestId('filter-count')).toHaveTextContent('1'));
    expect((await screen.findAllByTestId('inventory-row')).length).toBeGreaterThan(0);
  });
});

describe('Material mode', () => {
  it('has the Scan FAB and no action buttons, gap count or chevrons', async () => {
    await renderDashboard('md', { seed: 'sample' });
    await screen.findByTestId('headline');
    expect(screen.getByTestId('scan-fab')).toBeInTheDocument();
    expect(screen.queryByTestId('action-scan')).toBeNull();
    expect(screen.queryByTestId('gap-count')).toBeNull();
    const gaps = screen.getByTestId('gaps');
    expect(within(gaps).getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('iOS has both buttons under the readiness card', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    await screen.findByTestId('headline');
    expect(screen.getByTestId('action-scan')).toHaveTextContent('Scan item');
    expect(screen.getByTestId('action-add')).toHaveTextContent('Add manually');
  });
});

describe('Dashboard page, in-app reminders (§10.3.7)', () => {
  it('on the PWA the due reminders appear, open their screen and can be dismissed', async () => {
    await renderDashboard('ios', { seed: 'sample' });
    const area = await screen.findByTestId('dashboard-reminders');
    await waitFor(() => expect(within(area).getAllByTestId('reminder-row').length).toBeGreaterThan(0));
    const first = within(area).getAllByTestId('reminder-row')[0]!;
    const key = first.getAttribute('data-key');
    // The sample's earliest due: Paracetamol, expired on 31 Oct.
    expect(text(first)).toBe('Paracetamol 500 mgExpired 24 days ago');
    expect(within(area).getByTestId('reminders-more')).toBeInTheDocument();
    fireEvent.click(within(first).getByRole('button', { name: /Dismiss reminder/ }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('dashboard-reminders'))
          .getAllByTestId('reminder-row')
          .map((r) => r.getAttribute('data-key')),
      ).not.toContain(key),
    );
    fireEvent.click(within(screen.getByTestId('dashboard-reminders')).getAllByRole('link')[0]!);
    await screen.findByTestId('page-expiring');
  });
});
