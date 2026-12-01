// SPDX-License-Identifier: GPL-3.0-only
// Go-bag screens through the real App (docs/design/go-bag.md G 11 "Component / page"): the
// Dashboard switch hidden with no bag and shown with one, the segment overflow at 4 and 6 bags, the
// bag view numbers of fixture B, the At home meter note, the split suggestion and its dismissal,
// Bag setup's type switch and pets row, and the Inventory and Expiring scopes.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App from '../../../App';
import { initI18n, setLanguage } from '../../../i18n';
import { locationsRepository, petsRepository } from '../../../data/repositories';
import { createFakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import { testBoot } from '../../../test/boot';
import { resetScopes } from '../../hooks/useScope';
import { setAppMode, type AppMode } from '../../theme/mode';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  resetScopes();
  await setLanguage('en');
});

async function renderApp(mode: AppMode, seed: 'sample' | 'bag', path = '/') {
  setAppMode(mode);
  window.history.pushState({}, '', path);
  const platform = createFakePlatform({ online: true });
  const t = testBoot({ onboarded: true, seed });
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={t.boot} />);
  return t;
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Dashboard switch (G 8.1 item 1)', () => {
  it('is hidden with no bag: the page is the one of T8', async () => {
    await renderApp('ios', 'sample');
    await screen.findByTestId('headline');
    expect(screen.queryByTestId('dashboard-scope')).toBeNull();
    expect(screen.queryByTestId('note-water')).toBeNull();
  });

  it('shows "At home | Go bag" as a radiogroup with a bag, and At home has the meter notes', async () => {
    await renderApp('ios', 'bag');
    const group = await screen.findByRole('radiogroup', { name: 'Show readiness for' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map(text)).toEqual(['At home', 'Go bag']);
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
    expect(text(screen.getByTestId('headline'))).toBe('Covered for 5 days');
    expect(text(screen.getByTestId('note-water'))).toBe('Includes 3 L in the Go bag');
    expect(text(screen.getByTestId('note-food'))).toBe('Includes 2,700 kcal in the Go bag');
    expect(screen.getByRole('button', { name: 'Add a bag' })).toBeInTheDocument();
  });

  it('the Go bag segment shows the bag view with the numbers of fixture B', async () => {
    await renderApp('ios', 'bag');
    fireEvent.click(await screen.findByRole('radio', { name: 'Go bag' }));
    expect(text(await screen.findByTestId('bag-headline'))).toBe('Covered for 8 hours');
    expect(text(screen.getByTestId('bag-of-target'))).toBe('of the 72-hour target');
    expect(text(screen.getByTestId('bag-limiting'))).toBe('Water runs out first. Food would last 12 hours.');
    expect(text(screen.getByTestId('bag-kept'))).toBe('Kept in Hall, by the front door · for 2 adults and 1 child');
    expect(text(screen.getByTestId('bag-type'))).toBe('Go-bag at home');
    expect(text(screen.getByTestId('bag-counted'))).toBe('Counted at home');
    const water = text(screen.getByTestId('bag-water'));
    expect(water).toContain('8 hours');
    expect(water).toContain('3 L of 27 L');
    expect(water).toContain('24 L short');
    expect(water).toContain('3 people × 3 L × 3 days = 27 L');
    const food = text(screen.getByTestId('bag-food'));
    expect(food).toContain('2,700 of 16,200 kcal');
    expect(food).toContain('13,500 kcal short');
    expect(food).toContain('5,400 kcal a day × 3 days = 16,200 kcal');
    expect(text(screen.getByTestId('bag-weight-full'))).toBe('About 27.6 kg');
    expect(text(screen.getByTestId('bag-weight-packed'))).toBe('With water filled to target. About 3.6 kg packed now.');
    expect(text(screen.getByTestId('bag-weight-unknown'))).toBe('4 items have no weight');
    expect(text(screen.getByTestId('bag-split'))).toContain("That's about 13.8 kg for each adult.");
    expect(text(screen.getByTestId('bag-home-note'))).toBe("This bag's 3 L and 2,700 kcal also count in home cover.");
    expect(text(screen.getByTestId('bag-kit-count'))).toBe('3 of 11');
    const kit = screen.getByTestId('bag-kit');
    expect(within(kit).getAllByRole('link').map((a) => text(a).split('Missing')[0])).toEqual([
      'Usual medication',
      'Personal hygiene products',
      'Change of clothes',
      expect.stringContaining('5 more missing'),
      'Add from the kit list',
    ]);
    // add-essentials.md E 3 entry 4: "5 more missing" and "Add from the kit list" open the picker
    // for this bag; the named rows still go straight into the flow.
    expect(text(screen.getByTestId('bag-kit-more'))).toContain('5 more missing');
    expect(screen.getByTestId('bag-kit-more')).toHaveAttribute('href', '/essentials?location=loc_go_bag');
    expect(screen.getByTestId('bag-kit-picker')).toHaveAttribute('href', '/essentials?location=loc_go_bag');
    expect(text(screen.getByTestId('bag-kit-packed'))).toBe(
      'Packed: First-aid kit, Torch, Copies of important documents. Water and food are tracked by the meters above.',
    );
    expect(screen.getAllByTestId('bag-expiring-row')).toHaveLength(2);
    expect(text(screen.getByTestId('bag-see-all'))).toBe('See all 6 items in this bag');
  });

  it('dismissing the split suggestion hides it until the bag changes', async () => {
    await renderApp('ios', 'bag');
    fireEvent.click(await screen.findByRole('radio', { name: 'Go bag' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss this suggestion' }));
    await waitFor(() => expect(screen.queryByTestId('bag-split')).toBeNull());
    await act(() => locationsRepository.update('loc_go_bag', { targetHours: 168 }));
    expect(await screen.findByTestId('bag-split')).toBeInTheDocument();
  });

  it('four bags scroll sideways; six collapse into a "Bags" picker', async () => {
    await renderApp('md', 'bag');
    await screen.findByTestId('dashboard-scope');
    const locations = locationsRepository;
    const add = async (name: string) => {
      const l = await locations.create(name);
      await locations.update(l.id, { isBag: true });
    };
    await act(async () => {
      for (const n of ['Bag 2', 'Bag 3', 'Bag 4']) await add(n);
    });
    await waitFor(() => expect(within(screen.getByTestId('dashboard-scope')).getAllByRole('radio')).toHaveLength(5));
    expect(screen.getByRole('radiogroup', { name: 'Show readiness for' })).toHaveClass('mp-scope--scroll');
    await act(async () => {
      for (const n of ['Bag 5', 'Bag 6']) await add(n);
    });
    await waitFor(() => expect(within(screen.getByTestId('dashboard-scope')).getAllByRole('radio')).toHaveLength(2));
    fireEvent.click(screen.getByTestId('scope-bags'));
    const sheet = await screen.findByRole('dialog', { name: 'Show' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Bag 4' }));
    expect(await screen.findByTestId('bag-empty')).toBeInTheDocument();
    expect(text(screen.getByTestId('scope-bags'))).toBe('Bag 4');
  });
});

describe('Bag setup (G 8.2)', () => {
  it('the type switch flips Home cover; the pets row shows with a pet and adds the dog to the needs', async () => {
    await renderApp('ios', 'bag', '/tabs/settings/locations/loc_go_bag');
    await screen.findByTestId('bag-setup');
    expect(screen.getByTestId('bag-home')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId('bag-type-car'));
    expect(screen.getByTestId('bag-home')).toHaveAttribute('aria-checked', 'false');
    expect(text(screen.getByTestId('bag-home-foot'))).toMatch(/^Off, the default for a car kit/);
    fireEvent.click(screen.getByTestId('bag-type-home'));
    expect(text(screen.getByTestId('bag-needs-water'))).toBe('27 L');
    expect(text(screen.getByTestId('bag-pets-row'))).toContain('Include pets');
    expect(text(screen.getByTestId('bag-pets-row'))).toContain('Dog · adds 1 L water and 250 g food a day');
    fireEvent.click(screen.getByTestId('bag-pets'));
    expect(text(screen.getByTestId('bag-needs-water'))).toBe('30 L');
    expect(text(screen.getByTestId('bag-needs-dog'))).toBe('750 g');
    expect(text(screen.getByTestId('bag-weight-row'))).toContain('About 3.6 kg packed now · 4 items have no weight');
  });

  it('the pets row is hidden in a household without pets', async () => {
    await renderApp('ios', 'bag');
    await screen.findByTestId('page-dashboard');
    await act(() => petsRepository.remove('pet_dog'));
    window.history.pushState({}, '', '/tabs/settings/locations/loc_go_bag');
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')));
    await screen.findByTestId('bag-setup');
    expect(screen.queryByTestId('bag-pets-row')).toBeNull();
  });
});

describe('Inventory and Expiring scopes (G 8.4)', () => {
  it('Inventory: At home hides every bag item; the bag scope shows its 6 products and a link row', async () => {
    await renderApp('ios', 'bag', '/tabs/inventory');
    const group = await screen.findByRole('radiogroup', { name: 'Show items in' });
    expect(within(group).getAllByRole('radio').map(text)).toEqual(['All', 'At home', 'Go bag']);
    fireEvent.click(within(group).getByRole('radio', { name: 'At home' }));
    await waitFor(() => expect(screen.queryByText('Barras energéticas 50 g')).toBeNull());
    expect(text(screen.getByTestId('inventory-counts'))).toContain('21 batches');
    fireEvent.click(within(group).getByRole('radio', { name: 'Go bag' }));
    expect(await screen.findByText('Barras energéticas 50 g')).toBeInTheDocument();
    expect(text(screen.getByTestId('inventory-counts'))).toContain('6 batches');
    expect(text(screen.getByTestId('inventory-bag-link'))).toContain('Go bag: 8 of 72 hours');
    const agua = screen.getAllByTestId('inventory-row').find((r) => text(r).startsWith('Água 0.5 L'));
    expect(text(agua as HTMLElement)).toContain('1 of 2 batches');
  });

  it('Expiring: under All a bag batch carries the bag tag; the bag scope shows only its batches', async () => {
    await renderApp('ios', 'bag', '/tabs/expiring');
    await screen.findByTestId('expiring-scope');
    const tags = await screen.findAllByTestId('expiring-bag-tag');
    expect(tags[0]).toHaveAccessibleName('In the Go bag');
    fireEvent.click(screen.getByRole('radio', { name: 'Go bag' }));
    await waitFor(() => expect(screen.queryAllByTestId('expiring-bag-tag')).toHaveLength(0));
    expect(text(screen.getByTestId('expiring-count'))).toMatch(/^1 /);
  });
});
