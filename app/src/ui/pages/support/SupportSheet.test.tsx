// SPDX-License-Identifier: GPL-3.0-only
// The iOS tip jar (docs/architecture.md 10.7, 19 T21) through the real App and Settings, on the
// fake PurchasesService: prices only from the service, a spinner until they load, buy → finish →
// thanks, cancel, failure (E17), Ask to Buy, the App Store unreachable (O5), and proof that a
// purchase stores nothing and unlocks nothing.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App, { type Boot } from '../../../App';
import { getDb } from '../../../data/context';
import { initI18n, setLanguage } from '../../../i18n';
import { ROUTES } from '../../../routes';
import { NATIVE_CAPABILITIES } from '../../../services/platform/platform.native';
import { createFakePlatform } from '../../../services/platform/platform.fake';
import {
  createFakePurchases,
  type FakePurchasesOptions,
} from '../../../services/purchases/purchases.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import type { Services } from '../../../services/types';
import { testBoot } from '../../../test/boot';
import { settleTestApps } from '../../../test/liveApps';
import { setAppMode } from '../../theme/mode';
import { resetSupportSession } from './SupportSheet';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  // Unmount the app first (setup.ts would do it after this hook), so resetting the language and
  // the address does not run through a live app and its services.
  cleanup();
  await settleTestApps();
  resetSupportSession();
  window.history.pushState({}, '', '/');
  await setLanguage('en');
});

async function openSheet(options: FakePurchasesOptions = {}) {
  setAppMode('ios');
  window.history.pushState({}, '', ROUTES.settings);
  const purchases = createFakePurchases(options);
  const harness = testBoot({ onboarded: true, purchases });
  let started: Services | undefined;
  const boot: Boot = async (base) => {
    const state = await harness.boot(base);
    if (state.kind === 'ready') started = state.services;
    return state;
  };
  const platform = createFakePlatform({ platform: 'ios', capabilities: NATIVE_CAPABILITIES.ios });
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={boot} />);
  await screen.findByTestId('row-household');
  fireEvent.click(screen.getByTestId('row-support'));
  await screen.findByTestId('support-sheet');
  return {
    purchases,
    platform,
    harness,
    services: () => {
      if (!started) throw new Error('the app has not started');
      return started;
    },
  };
}

/** Everything the app could persist: every database table and both web storages. */
async function persistedState() {
  const db = getDb();
  const tables: Record<string, unknown[]> = {};
  for (const table of db.tables) tables[table.name] = await table.toArray();
  const storage = (s: Storage) =>
    Object.fromEntries(
      Array.from({ length: s.length }, (_, i) => s.key(i)!).map((k) => [k, s.getItem(k)]),
    );
  return {
    tables,
    local: storage(window.localStorage),
    session: storage(window.sessionStorage),
  };
}

/** The persisted state once the start-up bookkeeping (backup, notification reconcile) is done. */
async function settledState(services: Services) {
  // The start-up snapshot and reminder reconcile first; then nothing may change for a while.
  await act(async () => {
    await services.backup.whenIdle();
    await services.notifications.whenIdle();
  });
  let previous = JSON.stringify(await persistedState());
  for (let i = 0; i < 40; i++) {
    await act(() => new Promise((r) => setTimeout(r, 100)));
    const next = JSON.stringify(await persistedState());
    if (next === previous) return persistedState();
    previous = next;
  }
  throw new Error('the app never settled');
}

const buy = (id: 'small' | 'medium' | 'large') =>
  act(async () => {
    fireEvent.click(screen.getByTestId(`support-buy-${id}`));
  });

describe('Support sheet (iOS tip jar)', () => {
  it('lists three tiers with the prices from the service, and an honest line', async () => {
    await openSheet();
    expect(screen.getByRole('dialog', { name: 'Support MyPrepstock' })).toBeInTheDocument();
    expect(await screen.findByTestId('support-price-small')).toHaveTextContent('€0.99');
    expect(screen.getByTestId('support-price-medium')).toHaveTextContent('€2.99');
    expect(screen.getByTestId('support-price-large')).toHaveTextContent('€5.99');
    expect(screen.getByTestId('support-tier-small')).toHaveTextContent('Small tip');
    expect(screen.getByTestId('support-tier-medium')).toHaveTextContent('Medium tip');
    expect(screen.getByTestId('support-tier-large')).toHaveTextContent('Large tip');
    expect(screen.getByRole('button', { name: 'Medium tip, €2.99' })).toBeEnabled();
    expect(screen.getByTestId('support-sheet')).toHaveTextContent(
      'Nothing unlocks: every feature is already free, and stays free.',
    );
  });

  it('shows whatever price StoreKit formats (nothing is hard-coded)', async () => {
    await openSheet({ prices: { small: '1,09 US$', medium: '¥480', large: '£7.49' } });
    expect(await screen.findByTestId('support-price-small')).toHaveTextContent('1,09 US$');
    expect(screen.getByTestId('support-price-medium')).toHaveTextContent('¥480');
    expect(screen.getByTestId('support-price-large')).toHaveTextContent('£7.49');
  });

  it('shows a spinner and disabled buttons until the products load', async () => {
    await openSheet({ loadDelayMs: 200 });
    const button = screen.getByTestId('support-buy-small');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Small tip, loading the price from the App Store');
    expect(button.querySelector('.mp-sup-spin')).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId('support-buy-small')).toBeEnabled());
  });

  it('buy → finish → thanks, with no stored state and nothing unlocked', async () => {
    const { purchases, platform, services } = await openSheet();
    await screen.findByText('€0.99');
    const before = await settledState(services());
    const capabilities = { ...services().platform.capabilities };

    await buy('medium');

    expect(await screen.findByTestId('support-thanks')).toHaveTextContent('Thank you!');
    expect(purchases.calls.purchases).toEqual(['medium']);
    // The transaction was finished (acknowledged) before the thank-you.
    expect(purchases.calls.finished).toEqual(['medium']);
    // §10.8.3: a tip is not in the haptics map (StoreKit gives its own feedback).
    expect(platform.calls.haptics).toEqual([]);

    // §10.7 rule 4: nothing stored, nothing unlocked.
    expect(await persistedState()).toEqual(before);
    expect(services().platform.capabilities).toEqual(capabilities);

    // Done closes the sheet; reopening in the same session only says thank you again.
    fireEvent.click(screen.getByTestId('support-done'));
    await waitFor(() => expect(screen.queryByTestId('support-sheet')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('row-support'));
    expect(await screen.findByTestId('support-thanked')).toHaveTextContent(
      'Thank you for your tip.',
    );
    await waitFor(() => expect(screen.getByTestId('support-buy-small')).toBeEnabled());
    expect(await persistedState()).toEqual(before);
  });

  it('cancel: nothing is shown and nothing is finished', async () => {
    const { purchases } = await openSheet({ outcome: 'cancelled' });
    await screen.findByText('€0.99');
    await buy('small');
    expect(purchases.calls.purchases).toEqual(['small']);
    expect(purchases.calls.finished).toEqual([]);
    expect(screen.queryByTestId('support-thanks')).not.toBeInTheDocument();
    expect(screen.getByTestId('support-notice')).not.toBeVisible();
    expect(screen.getByTestId('support-buy-small')).toBeEnabled();
  });

  it('failure (E17): "The purchase did not go through. You were not charged."', async () => {
    const { purchases } = await openSheet({ outcome: 'failed' });
    await screen.findByText('€0.99');
    await buy('large');
    const notice = screen.getByTestId('support-notice');
    expect(notice).toBeVisible();
    expect(notice).toHaveTextContent('The purchase did not go through. You were not charged.');
    expect(purchases.calls.finished).toEqual([]);
    expect(screen.queryByTestId('support-thanks')).not.toBeInTheDocument();
    // A second try is possible, and clears the message while it runs.
    purchases.setOutcome('purchased');
    await buy('large');
    expect(await screen.findByTestId('support-thanks')).toBeInTheDocument();
  });

  it('Ask to Buy: "Waiting for approval"', async () => {
    await openSheet({ outcome: 'pending' });
    await screen.findByText('€0.99');
    await buy('small');
    expect(screen.getByTestId('support-notice')).toHaveTextContent('Waiting for approval');
    expect(screen.queryByTestId('support-thanks')).not.toBeInTheDocument();
  });

  it('App Store unreachable (O5): the message, and every button disabled', async () => {
    const { purchases } = await openSheet({ load: 'unavailable' });
    expect(await screen.findByTestId('support-unavailable')).toHaveTextContent(
      'The App Store cannot be reached right now',
    );
    for (const id of ['small', 'medium', 'large']) {
      expect(screen.getByTestId(`support-buy-${id}`)).toBeDisabled();
      expect(screen.getByTestId(`support-buy-${id}`)).toHaveAttribute('aria-busy', 'false');
    }
    expect(purchases.calls.purchases).toEqual([]);
    // Not now still closes it.
    fireEvent.click(screen.getByTestId('support-close'));
    await waitFor(() => expect(screen.queryByTestId('support-sheet')).not.toBeInTheDocument());
  });

  it('a tier StoreKit did not return is shown as not available', async () => {
    await openSheet({ tiers: ['small', 'medium'] });
    await screen.findByText('€0.99');
    const large = screen.getByTestId('support-buy-large');
    expect(large).toBeDisabled();
    expect(large).toHaveAccessibleName('Large tip, not available right now');
    expect(
      within(screen.getByTestId('support-tier-large')).getByText('Not available'),
    ).toBeVisible();
  });

  it('Escape and the dimmed background close the sheet', async () => {
    await openSheet();
    fireEvent.keyDown(screen.getByTestId('support-sheet'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('support-sheet')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('row-support'));
    await screen.findByTestId('support-sheet');
    fireEvent.click(screen.getByTestId('support-dim'));
    await waitFor(() => expect(screen.queryByTestId('support-sheet')).not.toBeInTheDocument());
  });

  it('is translated into pt-PT', async () => {
    await openSheet();
    await act(async () => {
      await setLanguage('pt-PT');
    });
    expect(await screen.findByRole('dialog', { name: 'Apoiar a MyPrepstock' })).toBeInTheDocument();
    expect(screen.getByTestId('support-tier-small')).toHaveTextContent('Gorjeta pequena');
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeInTheDocument();
  });
});
