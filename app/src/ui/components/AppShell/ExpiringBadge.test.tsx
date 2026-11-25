// SPDX-License-Identifier: GPL-3.0-only
// The Expiring tab badge (docs/architecture.md 8.4, 19 T11): expired + within the smallest
// threshold, unsnoozed: 3 on the sample household; hidden at 0.
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App from '../../../App';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import { testBoot } from '../../../test/boot';
import { setAppMode } from '../../theme/mode';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  await setLanguage('en');
});

function renderApp(seed?: 'sample') {
  setAppMode('ios');
  window.history.pushState({}, '', '/');
  const { boot } = testBoot({ onboarded: true, seed });
  render(
    <App services={{ platform: createFakePlatform(), scanner: createFakeScanner() }} boot={boot} />,
  );
}

// Under a full parallel run, booting the app (database, seed, lazy shell chunk, live queries) can
// take well over the default 1 s of `findBy`: wait for each stage with a generous timeout instead.
const SLOW = { timeout: 15_000 };

describe('Expiring tab badge', () => {
  it('shows 3 with the sample household', async () => {
    renderApp('sample');
    await screen.findByTestId('page-dashboard', {}, SLOW);
    // The badge appears when the due-list live query delivers (it is hidden while it loads).
    const badge = await screen.findByTestId('expiring-badge', {}, SLOW);
    await waitFor(() => expect(badge).toHaveTextContent('3 to act on'), SLOW);
    expect(badge.firstChild?.textContent).toBe('3');
  }, 30_000);

  it('is hidden when nothing is expired or due soon', async () => {
    renderApp();
    await screen.findByTestId('page-dashboard', {}, SLOW);
    await waitFor(() => expect(screen.getByTestId('tab-expiring')).toBeInTheDocument(), SLOW);
    // The Dashboard's live data has arrived (it renders `dashboard` only then), so the due list has.
    await screen.findByTestId('dashboard', {}, SLOW);
    expect(screen.queryByTestId('expiring-badge')).toBeNull();
  }, 30_000);
});
