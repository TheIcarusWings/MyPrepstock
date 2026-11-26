// SPDX-License-Identifier: GPL-3.0-only
// The onboarding screens (task T7) through the real App and start-up gate on a fresh fake database:
// steppers and their ranges, pet defaults, the target chips and the Portugal note, the preset copy,
// the live target card of the canvas sample household, language and units, Finish, and the route gate.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App, { type Boot } from '../../../App';
import { PET_DEFAULTS, type Language } from '../../../domain/types';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakePlatform, type FakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import type { Services } from '../../../services/types';
import { NATIVE_CAPABILITIES } from '../../../services/platform/platform.native';
import { testBoot, type TestBoot } from '../../../test/boot';
import { setAppMode } from '../../theme/mode';
import { patchForPetType } from './petDefaults';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  await setLanguage('en');
});

interface Opened {
  platform: FakePlatform;
  services(): Services;
  notifications: TestBoot['notifications'];
}

function open(
  path: string,
  options: { onboarded?: boolean; language?: Language; native?: boolean } = {},
): Opened {
  setAppMode('ios');
  window.history.pushState({}, '', path);
  const { boot, notifications } = testBoot(options);
  let started: Services | undefined;
  const capture: Boot = async (base) => {
    const state = await boot(base);
    if (state.kind === 'ready') started = state.services;
    return state;
  };
  const platform = createFakePlatform(
    options.native ? { platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios } : {},
  );
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={capture} />);
  return {
    platform,
    notifications,
    services: () => {
      if (!started) throw new Error('the app has not started');
      return started;
    },
  };
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const text = (testId: string) => screen.getByTestId(testId).textContent;

async function openHousehold() {
  const app = open('/onboarding/household');
  await screen.findByTestId('page-household');
  await screen.findByTestId('stepper-adults');
  return app;
}

async function openPreferences(options: { language?: Language } = {}) {
  const app = open('/onboarding/preferences', options);
  await screen.findByTestId('page-preferences');
  await screen.findByTestId('row-country');
  return app;
}

describe('Welcome', () => {
  it('shows the three promises, the hero slot and one primary action', async () => {
    open('/');
    await screen.findByTestId('page-welcome');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Know what you have, and how many days it lasts.',
    );
    expect(screen.getByText('No account needed.')).toBeInTheDocument();
    expect(screen.getByText('Works offline.')).toBeInTheDocument();
    expect(screen.getByText(/Only barcode lookups go online/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^A packed go bag beside stacked water jerricans/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    await screen.findByTestId('page-household');
  });

  it('is in pt-PT when the device language is Portuguese', async () => {
    open('/', { language: 'pt-PT' });
    await screen.findByTestId('page-welcome');
    expect(screen.getByRole('button', { name: 'Começar' })).toBeInTheDocument();
  });
});

describe('Household: people steppers (section 4.1 ranges)', () => {
  it('starts at 2 adults and 0 children and follows the live data', async () => {
    const app = await openHousehold();
    expect(within(screen.getByTestId('stepper-adults')).getByRole('status')).toHaveTextContent('2');
    click('One child more');
    await waitFor(() =>
      expect(within(screen.getByTestId('stepper-children')).getByRole('status')).toHaveTextContent('1'),
    );
    expect((await app.services().repositories.household.get()).children).toBe(1);
  });

  it('stops at 0 children, at 20 adults and never lets the household be empty', async () => {
    const app = await openHousehold();
    expect(screen.getByRole('button', { name: 'One child fewer' })).toBeDisabled();
    await app.services().repositories.household.update({ adults: 20 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'One adult more' })).toBeDisabled());
    await app.services().repositories.household.update({ adults: 1, children: 0 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'One adult fewer' })).toBeDisabled());
    // One adult and one child: the adult can go (a household of one child is allowed), the child can too.
    await app.services().repositories.household.update({ children: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'One adult fewer' })).toBeEnabled());
  });

  it('states the daily water and food of each person', async () => {
    await openHousehold();
    expect(screen.getByText('3 L water and 2,000 kcal a day each')).toBeInTheDocument();
    expect(screen.getByText('3 L water and 1,400 kcal a day each')).toBeInTheDocument();
  });
});

describe('Household: pets (section 4.2)', () => {
  it('adds a dog pre-filled with 1 L and 250 g, and removes it again', async () => {
    const app = await openHousehold();
    expect(screen.getByText('No pets')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add-pet'));
    await screen.findByTestId('pet-1');
    expect((screen.getByTestId('pet-1-water') as HTMLInputElement).value).toBe('1 L');
    expect((screen.getByTestId('pet-1-food') as HTMLInputElement).value).toBe('250 g');
    expect(screen.getByText('1 pet')).toBeInTheDocument();
    expect(screen.getByText('Typical amounts for a medium dog. Change them to match yours.')).toBeInTheDocument();
    expect(screen.getByTestId('add-pet')).toHaveTextContent('Add another pet');

    click('Remove pet 1');
    await waitFor(() => expect(screen.queryByTestId('pet-1')).toBeNull());
    expect(await app.services().repositories.pets.list()).toEqual([]);
  });

  it('switching the type replaces amounts that are still the old defaults (cat 250 ml / 70 g)', async () => {
    const app = await openHousehold();
    fireEvent.click(screen.getByTestId('add-pet'));
    await screen.findByTestId('pet-1');
    fireEvent.click(within(screen.getByTestId('pet-1')).getByRole('button', { name: 'Cat' }));
    await waitFor(() => expect((screen.getByTestId('pet-1-water') as HTMLInputElement).value).toBe('250 ml'));
    expect((screen.getByTestId('pet-1-food') as HTMLInputElement).value).toBe('70 g');
    const [pet] = await app.services().repositories.pets.list();
    expect(pet).toMatchObject({ type: 'cat', waterMlPerDay: 250, foodGPerDay: 70 });

    fireEvent.click(within(screen.getByTestId('pet-1')).getByRole('button', { name: 'Other' }));
    await waitFor(() => expect((screen.getByTestId('pet-1-water') as HTMLInputElement).value).toBe('0 ml'));
    expect((screen.getByTestId('pet-1-food') as HTMLInputElement).value).toBe('0 g');
  });

  it('keeps amounts the user edited when the type changes', async () => {
    const app = await openHousehold();
    fireEvent.click(screen.getByTestId('add-pet'));
    const water = (await screen.findByTestId('pet-1-water')) as HTMLInputElement;
    fireEvent.focus(water);
    fireEvent.change(water, { target: { value: '2 L' } });
    fireEvent.blur(water);
    await waitFor(() => expect(water.value).toBe('2 L'));
    fireEvent.click(within(screen.getByTestId('pet-1')).getByRole('button', { name: 'Cat' }));
    await waitFor(async () =>
      expect((await app.services().repositories.pets.list())[0]).toMatchObject({
        type: 'cat',
        waterMlPerDay: 2000,
        foodGPerDay: 250,
      }),
    );
  });

  it('reads a bare number in the unit being shown, and refuses text it cannot read', async () => {
    const app = await openHousehold();
    fireEvent.click(screen.getByTestId('add-pet'));
    const water = (await screen.findByTestId('pet-1-water')) as HTMLInputElement;
    fireEvent.focus(water);
    fireEvent.change(water, { target: { value: '1,5' } });
    fireEvent.blur(water);
    await waitFor(() => expect(water.value).toBe('1.5 L'));
    fireEvent.focus(water);
    fireEvent.change(water, { target: { value: 'lots' } });
    fireEvent.blur(water);
    await waitFor(() => expect(water.value).toBe('1.5 L'));
    expect((await app.services().repositories.pets.list())[0]?.waterMlPerDay).toBe(1500);
  });

  it('patchForPetType: untouched defaults follow the type, edited values stay', () => {
    expect(patchForPetType({ type: 'dog', ...PET_DEFAULTS.dog }, 'cat')).toEqual({
      type: 'cat',
      waterMlPerDay: 250,
      foodGPerDay: 70,
    });
    expect(patchForPetType({ type: 'cat', ...PET_DEFAULTS.cat }, 'dog')).toEqual({
      type: 'dog',
      waterMlPerDay: 1000,
      foodGPerDay: 250,
    });
    expect(patchForPetType({ type: 'dog', waterMlPerDay: 1000, foodGPerDay: 300 }, 'cat')).toEqual({
      type: 'cat',
    });
  });
});

describe('Household: days to cover and the live target card', () => {
  it('shows 70 L and 37,800 kcal for 2 adults, 1 child, 1 dog and 7 days', async () => {
    await openHousehold();
    click('One child more');
    fireEvent.click(screen.getByTestId('add-pet'));
    await waitFor(() => expect(text('target-water')).toBe('70 L'));
    expect(text('target-food')).toBe('37,800 kcal');
    const card = screen.getByTestId('target-card');
    expect(card).toHaveTextContent('Your target for 7 days');
    expect(card).toHaveTextContent('water, at 10 L a day');
    expect(card).toHaveTextContent('food, at 5,400 kcal a day');
  });

  it('offers 3 / 7 / 14 / Custom and updates the card', async () => {
    const app = await openHousehold();
    const chips = screen.getByTestId('target-chips');
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '3 days',
      '7 days',
      '14 days',
      'Custom',
    ]);
    expect(within(chips).getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(chips).getByRole('button', { name: '14 days' }));
    await waitFor(() => expect(screen.getByTestId('target-card')).toHaveTextContent('Your target for 14 days'));
    // 2 adults at 3 L and 2,000 kcal, 14 days
    await waitFor(() => expect(text('target-water')).toBe('84 L'));
    expect(text('target-food')).toBe('56,000 kcal');
    expect((await app.services().repositories.settings.get()).targetDays).toBe(14);
  });

  it('Custom takes any number of days from 1 to 365', async () => {
    const app = await openHousehold();
    fireEvent.click(within(screen.getByTestId('target-chips')).getByRole('button', { name: 'Custom' }));
    const field = (await screen.findByTestId('target-custom')) as HTMLInputElement;
    expect(field.value).toBe('7');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '30' } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.getByTestId('target-card')).toHaveTextContent('Your target for 30 days'));
    expect(within(screen.getByTestId('target-chips')).getByRole('button', { name: 'Custom' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '9000' } });
    fireEvent.blur(field);
    await waitFor(async () => expect((await app.services().repositories.settings.get()).targetDays).toBe(365));
  });

  it('shows the ANEPC note with its source link only while the Portugal preset is selected', async () => {
    const app = await openHousehold();
    expect(screen.queryByTestId('anepc-note')).toBeNull();
    await app.services().repositories.settings.update({ countryPresetId: 'pt' });
    const note = await screen.findByTestId('anepc-note');
    expect(note).toHaveTextContent(
      'ANEPC recommends a reserve for at least 2–3 days; many households aim for 7 or more.',
    );
    const link = within(note).getByRole('link', { name: 'View source' });
    expect(link).toHaveAttribute('href', 'https://prociv.gov.pt/media/ovjbpe1c/sismos-prepare-se-e-proteja-se.pdf');
    fireEvent.click(link);
    expect(app.platform.calls.opened).toEqual([link.getAttribute('href')]);
    await app.services().repositories.settings.update({ countryPresetId: 'custom' });
    await waitFor(() => expect(screen.queryByTestId('anepc-note')).toBeNull());
  });

  it('shows the ANEPC note in European Portuguese', async () => {
    const app = open('/onboarding/household', { language: 'pt-PT' });
    await screen.findByTestId('stepper-adults');
    await app.services().repositories.settings.update({ countryPresetId: 'pt' });
    expect(await screen.findByTestId('anepc-note')).toHaveTextContent(
      'A ANEPC recomenda uma reserva para, pelo menos, 2 a 3 dias; muitas famílias preferem 7 ou mais.',
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A sua casa');
  });
});

describe('Preferences: country, water, language, units', () => {
  it('selecting Portugal copies its water and target days, and shows the source and disclaimer', async () => {
    const app = await openPreferences();
    const { settings } = app.services().repositories;
    await settings.update({ waterMlPerPersonPerDay: 2000, targetDays: 14 });
    await waitFor(() => expect(text('stepper-water')).toContain('2 L'));
    expect(screen.queryByTestId('preset-source')).toBeNull();

    fireEvent.click(screen.getByTestId('row-country'));
    const sheet = await screen.findByRole('dialog', { name: 'Country' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Portugal' }));

    await waitFor(async () =>
      expect(await settings.get()).toMatchObject({
        countryPresetId: 'pt',
        waterMlPerPersonPerDay: 3000,
        targetDays: 7,
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(text('country-value')).toBe('Portugal');
    expect(text('stepper-water')).toContain('3 L');
    const foot = screen.getByTestId('preset-source');
    expect(foot).toHaveTextContent(
      'Based on ANEPC guidance. View source. MyPrepstock is not affiliated with ANEPC.',
    );
    expect(within(foot).getByRole('link', { name: 'View source' })).toHaveAttribute(
      'href',
      expect.stringContaining('prociv.gov.pt'),
    );
    expect(screen.getByTestId('row-essentials')).toHaveTextContent('14 items');
  });

  it('Other / custom copies 3 L and 7 days and has no source link', async () => {
    const app = await openPreferences();
    const { settings } = app.services().repositories;
    await settings.update({ countryPresetId: 'pt', waterMlPerPersonPerDay: 4000, targetDays: 3 });
    await screen.findByTestId('preset-source');
    fireEvent.click(screen.getByTestId('row-country'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: 'Other / custom' }));
    await waitFor(async () =>
      expect(await settings.get()).toMatchObject({
        countryPresetId: 'custom',
        waterMlPerPersonPerDay: 3000,
        targetDays: 7,
      }),
    );
    expect(screen.queryByTestId('preset-source')).toBeNull();
  });

  it('closes the country sheet with Cancel or Escape without changing anything', async () => {
    const app = await openPreferences();
    fireEvent.click(screen.getByTestId('row-country'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByTestId('row-country'));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await app.services().repositories.settings.get()).countryPresetId).toBe('custom');
  });

  it('the water stepper moves in 0.5 L steps within 0.5 to 20 L', async () => {
    const app = await openPreferences();
    const { settings } = app.services().repositories;
    expect(text('stepper-water')).toContain('3 L');
    click('Half a litre more');
    await waitFor(() => expect(text('stepper-water')).toContain('3.5 L'));
    expect((await settings.get()).waterMlPerPersonPerDay).toBe(3500);
    click('Half a litre less');
    click('Half a litre less');
    await waitFor(() => expect(text('stepper-water')).toContain('2.5 L'));
    await settings.update({ waterMlPerPersonPerDay: 500 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Half a litre less' })).toBeDisabled());
    await settings.update({ waterMlPerPersonPerDay: 20000 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Half a litre more' })).toBeDisabled());
  });

  it('the language switch applies at once and is saved', async () => {
    const app = await openPreferences();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Preferences');
    fireEvent.click(screen.getByTestId('row-language'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: 'Português (Portugal)' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Preferências'));
    expect(screen.getByRole('button', { name: 'Concluir configuração' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('pt-PT');
    await waitFor(async () => expect((await app.services().repositories.settings.get()).language).toBe('pt-PT'));
  });

  it('the units toggle switches the display to US customary and back, storing nothing imperial', async () => {
    const app = await openPreferences();
    const { settings } = app.services().repositories;
    const units = screen.getByTestId('units');
    expect(within(units).getByRole('button', { name: 'Metric' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(units).getByRole('button', { name: 'Imperial' }));
    await waitFor(() => expect(text('stepper-water')).toContain('101.4 fl oz'));
    expect(await settings.get()).toMatchObject({ unitSystem: 'imperial', waterMlPerPersonPerDay: 3000 });
    fireEvent.click(within(units).getByRole('button', { name: 'Metric' }));
    await waitFor(() => expect(text('stepper-water')).toContain('3 L'));
  });

  it('has no notification prompt, and says reminders come later', async () => {
    const app = await openPreferences();
    expect(
      screen.getByText('Reminders are offered later, when you save your first item with an expiry date.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/allow notifications/i)).toBeNull();
    // The only switch is the optional "Do you keep a go-bag?" (go-bag G 8.7), off.
    expect(screen.getAllByRole('switch').map((n) => n.getAttribute('data-testid'))).toEqual(['switch-gobag']);
    expect(screen.getByTestId('switch-gobag')).toHaveAttribute('aria-checked', 'false');
    expect((await app.services().repositories.settings.get()).remindersEnabled).toBe(false);
  });
});

describe('Finish and the route gate', () => {
  it('Finish setup sets onboardingCompletedAt and opens the Dashboard tab', async () => {
    const app = await openPreferences();
    const { settings } = app.services().repositories;
    expect((await settings.get()).onboardingCompletedAt).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
    await screen.findByTestId('page-dashboard');
    await waitFor(() => expect(window.location.pathname).toBe('/tabs/dashboard'));
    const done = (await settings.get()).onboardingCompletedAt;
    expect(done).not.toBeNull();
    // The reminders switch stays off: nothing was asked.
    expect((await settings.get()).remindersEnabled).toBe(false);
  });

  it('never asks for notifications: no reminder sheet and no system prompt (10.3.5 rule 1)', async () => {
    const app = open('/', { native: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Get started' }));
    await screen.findByTestId('page-household');
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await screen.findByTestId('page-preferences');
    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
    await screen.findByTestId('page-dashboard');
    // The start reconcile has run against the native fake.
    await waitFor(async () =>
      expect((await app.services().notifications.getPermission())).toBe('prompt'),
    );
    expect(screen.queryByTestId('prepermission-sheet')).toBeNull();
    expect(app.notifications().calls.requests).toBe(0);
    expect(app.notifications().calls.scheduled).toEqual([]);
    expect(await app.services().notifications.shouldShowPrePermission()).toBe(true);
  });

  it('walks Welcome, Household, Preferences, Dashboard', async () => {
    const app = open('/');
    fireEvent.click(await screen.findByRole('button', { name: 'Get started' }));
    await screen.findByTestId('page-household');
    fireEvent.click(await screen.findByRole('button', { name: 'One child more' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await screen.findByTestId('page-preferences');
    fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
    await screen.findByTestId('page-dashboard');
    expect((await app.services().repositories.household.get()).children).toBe(1);
  });

  it('a deep link to a tab before onboarding is completed goes to Welcome', async () => {
    open('/tabs/inventory');
    await screen.findByTestId('page-welcome');
    await waitFor(() => expect(window.location.pathname).toBe('/welcome'));
    expect(screen.queryByTestId('page-inventory')).toBeNull();
  });

  it('a deep link to Scan before onboarding is completed goes to Welcome', async () => {
    open('/scan');
    await screen.findByTestId('page-welcome');
  });

  it('after onboarding, the tabs open and the onboarding routes lead to the Dashboard', async () => {
    open('/tabs/inventory', { onboarded: true });
    await screen.findByTestId('page-inventory');
  });

  it('a relaunch after onboarding goes straight to the tabs, never to Welcome', async () => {
    open('/welcome', { onboarded: true });
    await screen.findByTestId('page-dashboard');
    expect(screen.queryByTestId('page-welcome')).toBeNull();
  });
});
