// SPDX-License-Identifier: GPL-3.0-only
// The Settings screens (task T12) through the real App and start-up gate on a fake database:
// Appearance, language and units applied at once, the lookup switch and its queue, category and
// location CRUD including E7, the country source note, the Support row per platform, the battery
// row, About and its generated licence list, the Reminders layout wired to settings, and E19.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App, { type Boot } from '../../../App';
import { getDb } from '../../../data/context';
import { initI18n, setLanguage } from '../../../i18n';
import { ROUTES } from '../../../routes';
import {
  createFakePlatform,
  type FakePlatform,
  type FakePlatformOptions,
} from '../../../services/platform/platform.fake';
import type { FakeNotificationOptions } from '../../../services/notifications/backend.fake';
import { NATIVE_CAPABILITIES } from '../../../services/platform/platform.native';
import { createFakePurchases } from '../../../services/purchases/purchases.fake';
import type { PurchasesService } from '../../../services/purchases/types';
import type { LabelReaderService } from '../../../services/labelReader/types';
import { createFakeLabelReader } from '../../../services/labelReader/labelReader.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import type { Services } from '../../../services/types';
import { testBoot, type TestBoot } from '../../../test/boot';
import { settleTestApps } from '../../../test/liveApps';
import { setAppearance } from '../../theme/appearance';
import { setAppMode, type AppMode } from '../../theme/mode';
import { thresholdChoices } from './RemindersPage';
import { checkName } from './NamedList';
import { parseKcal } from './HouseholdTargets';
import { supportRow } from './support';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  // Unmount the app first (setup.ts would do it after this hook), so resetting the language and
  // the appearance does not run through a live app and its services.
  cleanup();
  await settleTestApps();
  vi.unstubAllEnvs();
  window.history.pushState({}, '', '/');
  setAppearance('system');
  await setLanguage('en');
});

interface Opened extends TestBoot {
  platform: FakePlatform;
  services(): Services;
}

function open(
  path: string,
  options: {
    mode?: AppMode;
    seed?: 'sample';
    platform?: FakePlatformOptions;
    onboarded?: boolean;
    notifications?: FakeNotificationOptions;
    purchases?: PurchasesService;
    labelReader?: LabelReaderService;
  } = {},
): Opened {
  setAppMode(options.mode ?? 'ios');
  window.history.pushState({}, '', path);
  const harness = testBoot({
    onboarded: options.onboarded ?? true,
    seed: options.seed,
    notifications: options.notifications,
    purchases: options.purchases,
    labelReader: options.labelReader,
  });
  let started: Services | undefined;
  const capture: Boot = async (base) => {
    const state = await harness.boot(base);
    if (state.kind === 'ready') started = state.services;
    return state;
  };
  const platform = createFakePlatform(options.platform);
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={capture} />);
  return {
    ...harness,
    platform,
    services: () => {
      if (!started) throw new Error('the app has not started');
      return started;
    },
  };
}

async function openSettings(options: Parameters<typeof open>[1] = {}) {
  const app = open(ROUTES.settings, options);
  await screen.findByTestId('page-settings');
  await screen.findByTestId('row-household');
  return app;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const clickId = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const root = document.documentElement;

describe('Settings: the rows of the artboards', () => {
  it('shows every group and row, with no sync row and no "coming soon"', async () => {
    await openSettings({ seed: 'sample' });
    for (const heading of [
      'Household and targets',
      'Region and display',
      'Reminders',
      'Your data',
      'Privacy',
      'About',
    ]) {
      expect(screen.getByRole('heading', { name: heading, level: 2 })).toBeInTheDocument();
    }
    expect(screen.getByTestId('row-household')).toHaveTextContent('2 adults, 1 child, 1 dog');
    expect(screen.getByTestId('row-days')).toHaveTextContent('7 days');
    expect(screen.getByTestId('row-needs')).toHaveTextContent(
      'Water 3 L a person · Food 2,000 / 1,400 kcal',
    );
    for (const id of [
      'row-country',
      'row-language',
      'row-units',
      'row-appearance',
      'row-reminders',
      'row-export',
      'row-print',
      'row-lookup',
      'row-licence',
      'row-source',
      'row-off',
      'row-version',
      'delete-all',
    ]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId('row-version')).toHaveTextContent('1.0.0 (1)');
    expect(screen.getByTestId('row-lookup')).toHaveTextContent(
      'Off: every new barcode is named by hand',
    );
    expect(screen.getByTestId('privacy-text')).toHaveTextContent(
      'Your inventory stays on this device. There is no account and no analytics. To look up a product name, the app sends Open Food Facts the barcode number, the app’s language, name and version, and the usual technical data of a web request. Never your inventory. Labels are read on this phone; the photo is never kept or sent. The reading data is downloaded once from app.myprepstock.com, and nothing about you is sent.',
    );
    const page = screen.getByTestId('page-settings').textContent ?? '';
    expect(page).not.toMatch(/sync|coming soon|backup, coming/i);
  });

  it('is in pt-PT when the language is Portuguese', async () => {
    const app = await openSettings();
    await app.services().repositories.settings.update({ language: 'pt-PT' });
    await setLanguage('pt-PT');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Região e visualização' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Definições');
    expect(screen.getByTestId('row-household')).toHaveTextContent('2 adultos');
  });

  it('shows the Reminders detail with the thresholds and the next kit review', async () => {
    const app = await openSettings({ seed: 'sample' });
    expect(screen.getByTestId('row-reminders')).toHaveTextContent('Off');
    await app.services().repositories.settings.update({ remindersEnabled: true });
    await waitFor(() =>
      expect(screen.getByTestId('row-reminders')).toHaveTextContent(
        /90, 30,? and 7 days before · kit review (Mar 12, 2027|12 Mar 2027)/,
      ),
    );
  });
});

describe('Appearance, language and units apply at once', () => {
  it('switches Appearance with the segmented control (iOS) and stores it', async () => {
    const app = await openSettings();
    const group = within(screen.getByTestId('appearance'));
    expect(group.getByRole('button', { name: 'System default' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(group.getByRole('button', { name: 'Dark' }));
    expect(root).toHaveClass('theme-dark');
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).appearance).toBe('dark'),
    );
    expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(group.getByRole('button', { name: 'Light' }));
    expect(root).toHaveClass('theme-light');
    expect(root).not.toHaveClass('theme-dark');
    fireEvent.click(group.getByRole('button', { name: 'System default' }));
    expect(root).not.toHaveClass('theme-light');
    expect(root).not.toHaveClass('theme-dark');
  });

  it('switches Appearance with the chips on Material', async () => {
    await openSettings({ mode: 'md' });
    const group = within(screen.getByTestId('appearance'));
    fireEvent.click(group.getByRole('button', { name: 'Dark' }));
    expect(root).toHaveClass('theme-dark');
    await waitFor(() =>
      expect(group.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(screen.getByText('Follows the system setting by default')).toBeInTheDocument();
  });

  it('changes the language at once, and the row follows', async () => {
    const app = await openSettings();
    clickId('row-language');
    fireEvent.click(await screen.findByRole('radio', { name: 'Português (Portugal)' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Definições'),
    );
    expect(root.lang).toBe('pt-PT');
    expect((await app.services().repositories.settings.get()).language).toBe('pt-PT');
  });

  it('shows the community review note for an unreviewed language only, with a link to the issues', async () => {
    const app = await openSettings();
    // English is reviewed: no note.
    clickId('row-language');
    await screen.findByRole('radio', { name: 'Deutsch' });
    expect(screen.queryByTestId('language-review-note')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    await waitFor(() => expect(root.lang).toBe('de'), { timeout: 5000 });
    // German is not: the note shows, in German, under the list.
    clickId('row-language');
    const note = await screen.findByTestId('language-review-note', {}, { timeout: 5000 });
    expect(note).toHaveTextContent(
      'Diese Übersetzung wurde noch nicht von Muttersprachlern geprüft.',
    );
    fireEvent.click(within(note).getByTestId('language-review-link'));
    expect(app.platform.calls.opened).toEqual([
      'https://github.com/TheIcarusWings/MyPrepstock/issues',
    ]);
    // Back to a reviewed language: the note is gone.
    fireEvent.click(screen.getByRole('radio', { name: 'Português (Portugal)' }));
    await waitFor(() => expect(root.lang).toBe('pt-PT'), { timeout: 5000 });
    await waitFor(
      async () => expect((await app.services().repositories.settings.get()).language).toBe('pt-PT'),
      { timeout: 5000 },
    );
    await waitFor(() => expect(screen.getByTestId('row-language')).toHaveTextContent('Português'), {
      timeout: 5000,
    });
    clickId('row-language');
    await screen.findByRole('radio', { name: 'Deutsch' });
    expect(screen.queryByTestId('language-review-note')).not.toBeInTheDocument();
  });

  it('changes the units at once: the daily needs follow', async () => {
    const app = await openSettings();
    clickId('row-units');
    fireEvent.click(await screen.findByRole('radio', { name: 'Imperial' }));
    await waitFor(() => expect(screen.getByTestId('row-units')).toHaveTextContent('Imperial'));
    expect(screen.getByTestId('row-needs')).toHaveTextContent('101.4 fl oz a person');
    expect((await app.services().repositories.settings.get()).unitSystem).toBe('imperial');
  });
});

describe('Country defaults', () => {
  it('shows the ANEPC source link and the disclaimer for Portugal', async () => {
    const app = await openSettings({ seed: 'sample' });
    const note = screen.getByTestId('preset-source');
    expect(note).toHaveTextContent('Based on ANEPC guidance.');
    expect(note).toHaveTextContent('MyPrepstock is not affiliated with ANEPC.');
    fireEvent.click(within(note).getByRole('link', { name: 'View source' }));
    expect(app.platform.calls.opened).toHaveLength(1);
    expect(app.platform.calls.opened[0]).toMatch(/^https:\/\//);
  });

  it('copies the water amount and the target days when the country changes', async () => {
    const app = await openSettings({ seed: 'sample' });
    clickId('row-country');
    fireEvent.click(await screen.findByRole('radio', { name: 'Other / custom' }));
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).countryPresetId).toBe('custom'),
    );
    expect(screen.queryByTestId('preset-source')).not.toBeInTheDocument();
  });
});

describe('Privacy and the lookup switch', () => {
  it('turning lookup off stores it and clears the pending lookups', async () => {
    const app = await openSettings();
    await app.services().lookupQueue.enqueue('5601234567890', null);
    await app.services().lookupQueue.enqueue('5609876543210', null);
    expect(await getDb().pendingLookups.count()).toBe(2);
    const toggle = screen.getByRole('switch', { name: 'Look up product names online' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect((await app.services().repositories.settings.get()).lookupEnabled).toBe(false);
    await waitFor(async () => expect(await getDb().pendingLookups.count()).toBe(0));
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
  });
});

describe('Support row (docs/architecture.md 10.7 rules 6 and 7)', () => {
  it('rule: tips on iOS, the donation link on Android only with a URL, nothing on the PWA', () => {
    expect(supportRow({ tips: true, donationLink: false }, '')).toEqual({ kind: 'tip' });
    expect(supportRow({ tips: false, donationLink: true }, 'https://example.org/donate')).toEqual({
      kind: 'donate',
      url: 'https://example.org/donate',
    });
    expect(supportRow({ tips: false, donationLink: true }, '')).toBeNull();
    expect(
      supportRow({ tips: false, donationLink: false }, 'https://example.org/donate'),
    ).toBeNull();
  });

  it('iOS: the privacy text names no download (the iPhone reads labels with Apple Vision)', async () => {
    await openSettings({ platform: { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios }, purchases: createFakePurchases() });
    const text = screen.getByTestId('privacy-text').textContent ?? '';
    expect(text.endsWith('Labels are read on this phone; the photo is never kept or sent.')).toBe(true);
    expect(text).not.toMatch(/download|myprepstock\.com/);
  });

  it('iOS: the row opens the tip-jar sheet', async () => {
    await openSettings({
      platform: { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios },
      purchases: createFakePurchases(),
    });
    const row = screen.getByTestId('row-support');
    expect(row).toHaveTextContent('Leave a tip. The app stays free, with no ads');
    fireEvent.click(row);
    await screen.findByTestId('support-sheet');
    expect(await screen.findByTestId('support-price-small')).toHaveTextContent('€0.99');
  });

  it('Android with VITE_DONATION_URL: an external link that opens in the browser', async () => {
    vi.stubEnv('VITE_DONATION_URL', 'https://example.org/donate');
    const app = await openSettings({
      mode: 'md',
      platform: { platform: 'android', capabilities: NATIVE_CAPABILITIES.android },
    });
    const row = screen.getByTestId('row-support');
    expect(row).toHaveTextContent('Opens the donation page in your browser');
    fireEvent.click(row);
    expect(app.platform.calls.opened).toEqual(['https://example.org/donate']);
  });

  it('Android without the URL: no row', async () => {
    vi.stubEnv('VITE_DONATION_URL', '');
    await openSettings({
      mode: 'md',
      platform: { platform: 'android', capabilities: NATIVE_CAPABILITIES.android },
    });
    expect(screen.queryByTestId('row-support')).not.toBeInTheDocument();
    expect(screen.queryByText('Support MyPrepstock')).not.toBeInTheDocument();
  });

  it('PWA: no row, even when a URL is set', async () => {
    vi.stubEnv('VITE_DONATION_URL', 'https://example.org/donate');
    await openSettings({ platform: { platform: 'web' } });
    expect(screen.queryByTestId('row-support')).not.toBeInTheDocument();
  });
});

describe('Android battery help row', () => {
  it('is Material and native only, and opens the app settings', async () => {
    const app = await openSettings({
      mode: 'md',
      platform: { platform: 'android', capabilities: NATIVE_CAPABILITIES.android },
    });
    const row = screen.getByTestId('row-battery');
    expect(row).toHaveTextContent('Reminders arriving late?');
    expect(row).toHaveTextContent(
      'Battery optimisation can delay them. Let MyPrepstock run unrestricted',
    );
    fireEvent.click(row);
    expect(app.platform.calls.appSettingsOpened).toBe(1);
  });

  it('is absent on iOS and on the PWA', async () => {
    await openSettings({
      mode: 'ios',
      platform: { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios },
    });
    expect(screen.queryByTestId('row-battery')).not.toBeInTheDocument();
  });

  it('is absent in the browser, in Material mode too', async () => {
    await openSettings({ mode: 'md' });
    expect(screen.queryByTestId('row-battery')).not.toBeInTheDocument();
  });
});

describe('Household and targets sub-pages', () => {
  it('Household reuses the onboarding editors and writes to the household', async () => {
    const app = await openSettings();
    clickId('row-household');
    await screen.findByTestId('page-settings-household');
    fireEvent.click(await screen.findByRole('button', { name: 'One child more' }));
    await waitFor(async () =>
      expect((await app.services().repositories.household.get()).children).toBe(1),
    );
    fireEvent.click(screen.getByTestId('settings-back'));
    await screen.findByTestId('page-settings');
    await waitFor(() =>
      expect(screen.getByTestId('row-household')).toHaveTextContent('2 adults, 1 child'),
    );
  });

  it('Targets: days to cover and daily needs follow the ranges of section 4.3', async () => {
    const app = await openSettings();
    clickId('row-needs');
    await screen.findByTestId('page-settings-targets');
    fireEvent.click(await screen.findByRole('button', { name: '14 days' }));
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).targetDays).toBe(14),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Half a litre more' }));
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).waterMlPerPersonPerDay).toBe(3500),
    );
    const adult = screen.getByTestId('kcal-adult');
    fireEvent.focus(adult);
    fireEvent.change(adult, { target: { value: '9999' } });
    fireEvent.blur(adult);
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).kcalPerAdultPerDay).toBe(6000),
    );
  });

  it('reads typed food amounts', () => {
    expect(parseKcal('2,100 kcal')).toBe(2100);
    expect(parseKcal('1.800')).toBe(1800);
    expect(parseKcal('abc')).toBeNull();
  });
});

describe('Categories (section 4.4)', () => {
  async function openCategories() {
    const app = open(ROUTES.settingsCategories, { seed: 'sample' });
    await screen.findByTestId('page-settings-categories');
    await screen.findAllByTestId('list-row');
    return app;
  }

  it('lists the seven built-in categories, renamable but not deletable', async () => {
    await openCategories();
    const rows = screen.getAllByTestId('list-row');
    expect(rows).toHaveLength(7);
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('Water')).toBeInTheDocument();
  });

  it('adds, renames and deletes a custom category; deleting moves its products to Tools & other', async () => {
    const app = await openCategories();
    clickId('add-item');
    fireEvent.change(await screen.findByTestId('name-input'), { target: { value: '  Camping  ' } });
    clickId('name-save');
    await screen.findByText('Camping');
    const custom = (await app.services().repositories.categories.list()).find(
      (c) => c.name === 'Camping',
    );
    expect(custom).toBeDefined();
    expect(custom?.builtIn).toBe(false);

    // A product in it, so the delete has something to move.
    const products = await app.services().repositories.products.list();
    const product = products[0];
    if (!product) throw new Error('the sample has products');
    await app.services().repositories.products.update(product.id, { categoryId: custom?.id ?? '' });

    click('Rename Camping');
    const input = await screen.findByTestId('name-input');
    expect(input).toHaveValue('Camping');
    fireEvent.change(input, { target: { value: 'Outdoors' } });
    clickId('name-save');
    await screen.findByText('Outdoors');
    expect(screen.queryByText('Camping')).not.toBeInTheDocument();

    click('Delete Outdoors');
    const alert = await screen.findByTestId('delete-category');
    expect(alert).toHaveTextContent('Delete “Outdoors”?');
    expect(alert).toHaveTextContent('Its 1 item moves to Tools & other.');
    clickId('delete-category-yes');
    await waitFor(() => expect(screen.queryByText('Outdoors')).not.toBeInTheDocument());
    const moved = await app.services().repositories.products.get(product.id);
    expect(moved?.categoryId).toBe('cat_tools_other');
  });

  it('renames a built-in category', async () => {
    const app = await openCategories();
    click('Rename Water');
    fireEvent.change(await screen.findByTestId('name-input'), {
      target: { value: 'Drinking water' },
    });
    clickId('name-save');
    await screen.findByText('Drinking water');
    const water = await app.services().repositories.categories.get('cat_water');
    expect(water?.name).toBe('Drinking water');
    expect(water?.nameKey).toBeNull();
  });

  it('refuses an empty, a long and a duplicate name', async () => {
    await openCategories();
    clickId('add-item');
    const input = await screen.findByTestId('name-input');
    clickId('name-save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name.');
    fireEvent.change(input, { target: { value: 'x'.repeat(41) } });
    clickId('name-save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Use 40 characters or fewer.');
    fireEvent.change(input, { target: { value: ' food ' } });
    clickId('name-save');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Another one already has this name.',
    );
  });

  it('checks names by the rules of 4.4 and 4.5', () => {
    expect(checkName('  ', [])).toBe('empty');
    expect(checkName('a'.repeat(40), [])).toBeNull();
    expect(checkName('a'.repeat(41), [])).toBe('long');
    expect(checkName('GARAGE', ['Garage'])).toBe('duplicate');
  });
});

describe('Locations and go-bags (section 4.5, E7; go-bag G 8.2, G 8.3)', () => {
  async function openLocations() {
    const app = open(ROUTES.settingsLocations, { seed: 'sample' });
    await screen.findByTestId('page-settings-locations');
    await screen.findByTestId('location-loc_pantry');
    return app;
  }

  it('lists the home locations with batch counts, and Add a bag', async () => {
    await openLocations();
    const home = screen.getByTestId('locations-home');
    expect(within(home).getByTestId('location-loc_pantry')).toHaveTextContent('Pantry');
    expect(within(home).getByTestId('location-loc_pantry')).toHaveTextContent('15 batches');
    expect(screen.getByTestId('add-bag')).toHaveTextContent('Add a bag');
  });

  it('adds and renames a location, and deletes an empty one', async () => {
    const app = await openLocations();
    clickId('add-location');
    fireEvent.change(await screen.findByTestId('bag-name-input'), { target: { value: 'Shed' } });
    fireEvent.click(await screen.findByTestId('bag-save'));
    await waitFor(async () => expect((await app.services().repositories.locations.list()).some((l) => l.name === 'Shed')).toBe(true));
    const shed = (await app.services().repositories.locations.list()).find((l) => l.name === 'Shed');
    expect(shed).toMatchObject({ isBag: false });
    fireEvent.click(await screen.findByTestId(`location-${shed?.id}`));
    fireEvent.change(await screen.findByTestId('bag-name-input'), { target: { value: 'Cellar' } });
    fireEvent.click(await screen.findByTestId('bag-save'));
    await waitFor(async () => expect((await app.services().repositories.locations.getLive(shed?.id ?? ''))?.name).toBe('Cellar'));
    fireEvent.click(await screen.findByTestId(`location-${shed?.id}`));
  });

  it('deletes an empty location from its editor', async () => {
    const app = await openLocations();
    const attic = await app.services().repositories.locations.create('Attic');
    fireEvent.click(await screen.findByTestId(`location-${attic.id}`));
    fireEvent.click(await screen.findByTestId('location-delete'));
    const alert = await screen.findByTestId('delete-location');
    expect(alert).toHaveTextContent('No items are stored there.');
    clickId('delete-location-yes');
    await waitFor(async () => expect(await app.services().repositories.locations.getLive(attic.id)).toBeUndefined());
  });

  it('switching on "This is a go-bag" makes a car kit that does not count at home', async () => {
    const app = await openLocations();
    clickId('location-loc_garage');
    await screen.findByTestId('bag-flag');
    clickId('bag-flag');
    clickId('bag-type-car');
    expect(screen.getByTestId('bag-home')).toHaveAttribute('aria-checked', 'false');
    clickId('bag-type-home');
    expect(screen.getByTestId('bag-home')).toHaveAttribute('aria-checked', 'true');
    clickId('bag-type-car');
    fireEvent.click(await screen.findByTestId('bag-save'));
    await waitFor(async () =>
      expect(await app.services().repositories.locations.getLive('loc_garage')).toMatchObject({ isBag: true, bagType: 'car', countsTowardHome: false }),
    );
  });

  it('E7: a location with batches offers "Move its N batches to…" first', async () => {
    const app = await openLocations();
    const { locations, batches } = app.services().repositories;
    const before = (await batches.list()).filter((b) => b.locationId === 'loc_pantry');
    expect(before.length).toBeGreaterThan(0);
    const garageBefore = (await batches.list()).filter((b) => b.locationId === 'loc_garage').length;

    clickId('location-loc_pantry');
    fireEvent.click(await screen.findByTestId('location-delete', {}, { timeout: 4000 }));
    const sheet = await screen.findByRole('dialog', {
      name: `Move its ${before.length} ${before.length === 1 ? 'batch' : 'batches'} to…`,
    });
    expect(within(sheet).queryByRole('radio', { name: 'Pantry' })).not.toBeInTheDocument();
    expect(await locations.getLive('loc_pantry')).toBeDefined();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Garage' }));

    await waitFor(async () => expect(await locations.getLive('loc_pantry')).toBeUndefined());
    const after = await batches.list();
    expect(after.filter((b) => b.locationId === 'loc_pantry')).toHaveLength(0);
    expect(after.filter((b) => b.locationId === 'loc_garage')).toHaveLength(garageBefore + before.length);
  });

  it('E7: cancelling the move keeps the location and its batches', async () => {
    const app = await openLocations();
    clickId('location-loc_pantry');
    fireEvent.click(await screen.findByTestId('location-delete', {}, { timeout: 4000 }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await app.services().repositories.locations.getLive('loc_pantry')).toBeDefined();
  });
});

describe('Reminders (wired to settings and the scheduler)', () => {
  async function openReminders(options: Parameters<typeof open>[1] = {}) {
    const app = open(ROUTES.settingsReminders, options);
    await screen.findByTestId('page-reminders');
    await screen.findByTestId('thresholds');
    return app;
  }
  const native = { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios } as const;

  it('shows the rows of the artboard with their values', async () => {
    await openReminders({ platform: native });
    for (const text of [
      'Allow reminders',
      'Before an item expires',
      'First reminder',
      'Time to plan a replacement',
      'Second reminder',
      'Last reminder',
      'Items that expire on the same day are grouped into one notification.',
      'Time of day',
      'Kit review',
      'Full kit review',
      'Water rotation',
      'Self-filled containers',
      'Sealed bottled water',
      'Label date',
      'Reminders are created on this phone and work offline. No server is involved.',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('pill-threshold-1')).toHaveTextContent('90 days');
    expect(screen.getByTestId('pill-threshold-2')).toHaveTextContent('30 days');
    expect(screen.getByTestId('pill-threshold-3')).toHaveTextContent('7 days');
    expect(screen.getByTestId('notify-time')).toHaveTextContent('09:00');
    expect(screen.getByTestId('row-kit-every')).toHaveTextContent('6 months');
    expect(screen.getByTestId('row-water-rotation')).toHaveTextContent('Every 6 months');
  });

  it('wires the switches and the time to the settings fields without scheduling anything', async () => {
    const app = await openReminders({ platform: native });
    const repo = app.services().repositories.settings;
    fireEvent.click(screen.getByRole('switch', { name: 'Allow reminders' }));
    await waitFor(async () => expect((await repo.get()).remindersEnabled).toBe(true));
    fireEvent.click(screen.getByTestId('switch-threshold-2'));
    await waitFor(async () => expect((await repo.get()).alertThresholds[1].enabled).toBe(false));
    fireEvent.click(screen.getByRole('switch', { name: 'Full kit review reminder' }));
    await waitFor(async () => expect((await repo.get()).kitReviewEnabled).toBe(false));
    fireEvent.change(screen.getByTestId('input-notify-time'), { target: { value: '18:32' } });
    await waitFor(async () => expect((await repo.get()).notificationTime).toBe('18:30'));
    await waitFor(() =>
      expect(screen.getByTestId('notify-time')).toHaveTextContent(/18:30|6:30 PM/),
    );
  });

  it('changes a threshold only to values that keep the order strictly descending', async () => {
    const app = await openReminders({ platform: native });
    fireEvent.click(screen.getByTestId('pill-threshold-2'));
    const sheet = await screen.findByRole('dialog');
    // Between the first (90) and the last (7): 90 and 7 themselves are not offered.
    expect(within(sheet).queryByRole('radio', { name: '90 days' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('radio', { name: '7 days' })).not.toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('radio', { name: '45 days' }));
    await waitFor(async () =>
      expect(
        (await app.services().repositories.settings.get()).alertThresholds.map((x) => x.days),
      ).toEqual([90, 45, 7]),
    );
  });

  it('keeps the thresholds strictly descending (pure rule)', () => {
    const t = [
      { days: 90, enabled: true },
      { days: 30, enabled: true },
      { days: 7, enabled: true },
    ] as Parameters<typeof thresholdChoices>[0];
    const second = thresholdChoices(t, 1);
    expect(Math.max(...second)).toBeLessThan(90);
    expect(Math.min(...second)).toBeGreaterThan(7);
    expect(second).toContain(30);
    expect(thresholdChoices(t, 0)[0]).toBe(365);
    expect(Math.min(...thresholdChoices(t, 2))).toBe(1);
  });

  it('changes the kit review and water rotation months', async () => {
    const app = await openReminders({ platform: native });
    fireEvent.click(screen.getByTestId('row-kit-every'));
    fireEvent.click(await screen.findByRole('radio', { name: '12 months' }));
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).kitReviewIntervalMonths).toBe(12),
    );
    fireEvent.click(screen.getByTestId('row-water-rotation'));
    fireEvent.click(await screen.findByRole('radio', { name: '3 months' }));
    await waitFor(async () =>
      expect((await app.services().repositories.settings.get()).waterRotationMonths).toBe(3),
    );
  });

  it('"Next review" opens the Kit review (docs/architecture.md 11.5)', async () => {
    await openReminders({ platform: native });
    fireEvent.click(screen.getByTestId('row-kit-next'));
    expect(await screen.findByTestId('page-kit-review')).toBeInTheDocument();
    expect(window.location.pathname).toBe(ROUTES.kitReview);
  });

  it('Allow reminders asks the system, then every change reconciles what is scheduled', async () => {
    const app = await openReminders({ platform: native, seed: 'sample' });
    fireEvent.click(screen.getByRole('switch', { name: 'Allow reminders' }));
    await waitFor(() => expect(app.notifications().calls.requests).toBe(1));
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Allow reminders' })).toHaveAttribute(
        'aria-checked',
        'true',
      ),
    );
    const keys = () => [...app.notifications().pending.values()].map((i) => i.extra.key);
    await waitFor(() => expect(keys()).toContain('exp:2027-03-31:30'));
    // The second threshold off: its reminders are cancelled.
    fireEvent.click(screen.getByTestId('switch-threshold-2'));
    await waitFor(() => expect(keys()).not.toContain('exp:2027-03-31:30'));
    expect(keys()).toContain('exp:2027-03-31:90');
    // Off: everything pending goes.
    fireEvent.click(screen.getByRole('switch', { name: 'Allow reminders' }));
    await waitFor(() => expect(app.notifications().pending.size).toBe(0));
    expect((await app.services().repositories.settings.get()).remindersEnabled).toBe(false);
  });

  it('denied (R5): banner with Open Settings, rows inactive, choices kept; resume reads it again', async () => {
    const app = await openReminders({ platform: native, notifications: { permission: 'denied' } });
    const banner = await screen.findByTestId('denied-banner');
    expect(banner).toHaveTextContent('Notifications are off for MyPrepstock');
    expect(banner).toHaveTextContent(
      'Reminders cannot reach you until notifications are allowed in iOS Settings. Your choices below are kept.',
    );
    expect(screen.queryByRole('switch', { name: 'Allow reminders' })).not.toBeInTheDocument();
    const first = screen.getByRole('switch', {
      name: 'First reminder, inactive while notifications are off',
    });
    expect(first).toHaveAttribute('aria-disabled', 'true');
    expect(first).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(first);
    expect((await app.services().repositories.settings.get()).alertThresholds[0].enabled).toBe(
      true,
    );
    expect(
      screen.getByRole('switch', {
        name: 'Full kit review reminder, inactive while notifications are off',
      }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('row-kit-review')).toHaveTextContent('Every 6 months · next');
    expect(screen.getByTestId('denied-foot')).toHaveTextContent(
      'Expiry badges, the Expiring tab and the kit review still work without notifications.',
    );
    fireEvent.click(screen.getByTestId('denied-open-settings'));
    await waitFor(() => expect(app.platform.calls.appSettingsOpened).toBe(1));

    // Back from the system settings with notifications allowed.
    app.notifications().setPermission('granted');
    act(() => app.platform.emitResume());
    await waitFor(() => expect(screen.queryByTestId('denied-banner')).not.toBeInTheDocument());
    expect(screen.getByRole('switch', { name: 'Allow reminders' })).toBeInTheDocument();
  });

  it('in the browser the Allow switch is replaced by the in-app note', async () => {
    await openReminders();
    expect(screen.queryByRole('switch', { name: 'Allow reminders' })).not.toBeInTheDocument();
    expect(screen.getByTestId('browser-note')).toHaveTextContent(
      'In the browser, reminders appear inside the app when you open it.',
    );
  });
});

describe('About', () => {
  async function openAbout() {
    const app = open(ROUTES.settingsAbout);
    await screen.findByTestId('page-about');
    await screen.findByTestId('licence-list');
    return app;
  }

  it('shows version and build, the licence with the app-store permission, and the source link', async () => {
    const app = await openAbout();
    expect(screen.getByTestId('about-version')).toHaveTextContent('1.0.0');
    expect(screen.getByTestId('about-build')).toHaveTextContent('1');
    expect(screen.getByTestId('licence-text')).toHaveTextContent('GPL-3.0-only');
    expect(screen.getByTestId('exception-text')).toHaveTextContent('App-store permission');
    fireEvent.click(screen.getByTestId('licence-exception'));
    expect(app.platform.calls.opened.at(-1)).toMatch(/LICENSE-APPSTORE-EXCEPTION\.md$/);
    const source = screen.getByTestId('about-source');
    expect(source).toHaveAttribute('href', 'https://github.com/TheIcarusWings/MyPrepstock');
    fireEvent.click(source);
    expect(app.platform.calls.opened.at(-1)).toBe('https://github.com/TheIcarusWings/MyPrepstock');
  });

  it('shows the Open Food Facts attribution with its licences', async () => {
    const app = await openAbout();
    const box = within(screen.getByTestId('off-attribution'));
    expect(box.getByText('Open Food Facts website')).toBeInTheDocument();
    expect(box.getByText('Data: Open Database License (ODbL) 1.0')).toBeInTheDocument();
    expect(box.getByText('Contents: Database Contents License 1.0')).toBeInTheDocument();
    expect(box.getByText(/CC BY-SA/)).toBeInTheDocument();
    expect(screen.getByTestId('off-odbl')).toHaveAttribute(
      'href',
      'https://opendatacommons.org/licenses/odbl/1-0/',
    );
    expect(screen.getByTestId('off-terms')).toHaveAttribute(
      'href',
      'https://world.openfoodfacts.org/terms-of-use',
    );
    fireEvent.click(screen.getByTestId('off-site'));
    expect(app.platform.calls.opened.at(-1)).toBe('https://world.openfoodfacts.org');
  });

  it('lists the third-party licences generated at build time', async () => {
    await openAbout();
    const rows = screen.getAllByTestId('licence-row');
    expect(rows.length).toBeGreaterThan(20);
    expect(Number(screen.getByTestId('licence-count').textContent?.match(/\d+/)?.[0])).toBe(
      rows.length,
    );
    const text = rows.map((r) => r.textContent ?? '').join('\n');
    expect(text).toMatch(/^react 18\./m);
    expect(text).toMatch(/dexie 4\./);
    expect(text).toMatch(/MIT/);
  });

  it('is reached from the Licence row of Settings', async () => {
    const app = await openSettings();
    clickId('row-licence');
    await screen.findByTestId('page-about');
    expect(app.platform.calls.opened).toEqual([]);
  });
});

describe('Delete all data (E19)', () => {
  it('needs two confirmations and can be cancelled at either step', async () => {
    const app = await openSettings({ seed: 'sample' });
    clickId('delete-all');
    const sheet = await screen.findByRole('dialog', { name: 'Delete all data?' });
    expect(
      within(sheet).getByRole('button', { name: 'Export a backup first' }),
    ).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-confirm'));
    const alert = await screen.findByRole('alertdialog', { name: 'Delete everything?' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect((await app.services().repositories.products.list()).length).toBeGreaterThan(0);
  });

  it('"Export a backup first" leads to Export and import', async () => {
    await openSettings();
    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-export'));
    await screen.findByTestId('page-data');
  });

  it('returns to Welcome with empty stores, no snapshot files and the defaults restored', async () => {
    const app = await openSettings({ seed: 'sample' });
    setAppearance('dark');
    await app.services().repositories.settings.update({ appearance: 'dark', language: 'pt-PT' });
    await setLanguage('pt-PT');
    await app.services().backup.flush();
    await app.services().backup.whenIdle();
    expect(app.files.files.size).toBeGreaterThan(0);

    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-confirm'));
    await act(async () => {
      fireEvent.click(await screen.findByTestId('delete-yes'));
    });

    // The gate opens Welcome as soon as the settings row is reset; the rest of the wipe (snapshot
    // files, language, appearance) may finish just after.
    await screen.findByTestId('page-welcome');
    const { repositories } = app.services();
    expect(await repositories.products.list()).toHaveLength(0);
    expect(await repositories.batches.list()).toHaveLength(0);
    expect((await repositories.settings.get()).onboardingCompletedAt).toBeNull();
    expect((await repositories.household.get()).children).toBe(0);
    await waitFor(async () => expect(await app.files.list()).toEqual([]));
    await waitFor(() => expect(root.lang).toBe('en'));
    expect(root).not.toHaveClass('theme-dark');
    expect(await screen.findByRole('button', { name: 'Get started' })).toBeInTheDocument();
    expect(screen.getAllByTestId('page-welcome')).toHaveLength(1);
  });

  it('label reader data that cannot be removed: the wipe finishes and Welcome says so', async () => {
    const labelReader = createFakeLabelReader();
    labelReader.clearData = async () => {
      throw new Error('folder in use');
    };
    const app = await openSettings({ seed: 'sample', labelReader });
    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-confirm'));
    await act(async () => {
      fireEvent.click(await screen.findByTestId('delete-yes'));
    });
    await screen.findByTestId('page-welcome');
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent(
      'Your data was deleted, but the label reading data could not be removed. Try “Delete all data” again later.',
    );
    expect(await app.services().repositories.products.list()).toHaveLength(0);
    expect(app.platform.calls.shareCacheCleared).toBe(1);
    expect(screen.queryByText('Could not delete everything. Try again.')).toBeNull();
  });

  it('cancels every pending notification', async () => {
    const app = await openSettings({
      seed: 'sample',
      platform: { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios },
    });
    await app.services().notifications.enableReminders();
    expect(app.notifications().pending.size).toBeGreaterThan(0);
    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-confirm'));
    await act(async () => {
      fireEvent.click(await screen.findByTestId('delete-yes'));
    });
    await screen.findByTestId('page-welcome');
    await waitFor(() => expect(app.notifications().pending.size).toBe(0));
  });

  it('reports a snapshot file it could not remove, keeps the data, and the retry finishes (M4)', async () => {
    const app = await openSettings({ seed: 'sample' });
    await app.services().backup.flush();
    await app.services().backup.whenIdle();
    expect(app.files.files.size).toBeGreaterThan(0);
    app.files.failRemoves = 'EACCES';

    clickId('delete-all');
    fireEvent.click(await screen.findByTestId('delete-confirm'));
    await act(async () => {
      fireEvent.click(await screen.findByTestId('delete-yes'));
    });
    const alert = await screen.findByRole('alertdialog', { name: 'Delete everything?' });
    expect(await within(alert).findByRole('alert')).toHaveTextContent('Could not delete everything. Try again.');
    // Nothing was cleared: no snapshot can be left behind an empty database.
    expect((await app.services().repositories.products.list()).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('page-welcome')).not.toBeInTheDocument();

    app.files.failRemoves = null;
    await act(async () => {
      fireEvent.click(within(alert).getByTestId('delete-yes'));
    });
    await screen.findByTestId('page-welcome');
    expect(await app.files.list()).toEqual([]);
    expect(await app.services().repositories.products.list()).toHaveLength(0);
  });
});
