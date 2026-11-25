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

describe('Expiring tab badge', () => {
  it('shows 3 with the sample household', async () => {
    renderApp('sample');
    const badge = await screen.findByTestId('expiring-badge');
    expect(badge).toHaveTextContent('3');
    expect(badge).toHaveTextContent('3 to act on');
  });

  it('is hidden when nothing is expired or due soon', async () => {
    renderApp();
    await screen.findByTestId('page-dashboard');
    await waitFor(() => expect(screen.getByTestId('tab-expiring')).toBeInTheDocument());
    expect(screen.queryByTestId('expiring-badge')).toBeNull();
  });
});
