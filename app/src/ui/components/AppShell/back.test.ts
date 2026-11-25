// SPDX-License-Identifier: GPL-3.0-only
// The Android back behaviour table (docs/architecture.md 10.8 rule 7, 19 T20), as data. The sheets
// and the add flow consume the press before the shell sees it (useBackClose, AddFlow); the rows
// below are what the shell does with a press nobody else took. tests/e2e/back-button.spec.ts runs
// the same table end to end, sheets and add flow included.
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../../../routes';
import { decideBack, TAB_ROOTS, topIonicOverlay, type BackAction, type BackContext } from './back';

const TABLE: Array<[string, BackContext, BackAction]> = [
  ['an Ionic sheet is open on the Dashboard', { overlayOpen: true, path: ROUTES.dashboard, canGoBack: false }, 'closeOverlay'],
  ['an Ionic sheet is open on an item', { overlayOpen: true, path: '/tabs/inventory/p_1', canGoBack: true }, 'closeOverlay'],
  ['Dashboard root', { overlayOpen: false, path: ROUTES.dashboard, canGoBack: false }, 'exit'],
  ['Dashboard root, other tabs visited before', { overlayOpen: false, path: ROUTES.dashboard, canGoBack: true }, 'exit'],
  ['Welcome', { overlayOpen: false, path: ROUTES.welcome, canGoBack: false }, 'exit'],
  ['Inventory tab, reached from the Dashboard', { overlayOpen: false, path: ROUTES.inventory, canGoBack: true }, 'goBack'],
  ['Expiring tab, no history (notification)', { overlayOpen: false, path: ROUTES.expiring, canGoBack: false }, 'toDashboard'],
  ['Settings tab, no history', { overlayOpen: false, path: ROUTES.settings, canGoBack: false }, 'toDashboard'],
  ['Scan tab, no history', { overlayOpen: false, path: ROUTES.scanTab, canGoBack: false }, 'toDashboard'],
  ['item detail', { overlayOpen: false, path: '/tabs/inventory/p_1', canGoBack: true }, 'goBack'],
  ['item detail opened from a notification', { overlayOpen: false, path: '/tabs/inventory/p_1', canGoBack: false }, 'toDashboard'],
  ['a Settings sub-page', { overlayOpen: false, path: ROUTES.settingsAbout, canGoBack: true }, 'goBack'],
  ['Kit review', { overlayOpen: false, path: ROUTES.kitReview, canGoBack: true }, 'goBack'],
  ['Kit review from a notification', { overlayOpen: false, path: ROUTES.kitReview, canGoBack: false }, 'toDashboard'],
  ['Android full-screen Scan', { overlayOpen: false, path: ROUTES.scanFull, canGoBack: true }, 'goBack'],
  ['onboarding, Household', { overlayOpen: false, path: ROUTES.onboardingHousehold, canGoBack: true }, 'goBack'],
];

describe('Android back: the shell behaviour table', () => {
  it.each(TABLE)('%s', (_name, context, expected) => {
    expect(decideBack(context)).toBe(expected);
  });

  it('covers every tab root', () => {
    const covered = new Set(TABLE.map(([, c]) => c.path));
    for (const root of TAB_ROOTS) expect(covered.has(root)).toBe(true);
  });
});

describe('topIonicOverlay', () => {
  it('finds the last presented overlay and skips hidden ones', () => {
    const root = document.createElement('div');
    const make = (tag: string, hidden: boolean) => {
      const el = document.createElement(tag) as HTMLElement & { dismiss?: () => Promise<boolean> };
      if (hidden) el.classList.add('overlay-hidden');
      el.dismiss = async () => true;
      root.append(el);
      return el;
    };
    expect(topIonicOverlay(root)).toBeNull();
    const modal = make('ion-modal', false);
    make('ion-action-sheet', true);
    expect(topIonicOverlay(root)).toBe(modal);
    const sheet = make('ion-action-sheet', false);
    expect(topIonicOverlay(root)).toBe(sheet);
  });
});
