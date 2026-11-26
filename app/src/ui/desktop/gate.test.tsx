// SPDX-License-Identifier: GPL-3.0-only
// The native-platform gate of the desktop web layout (docs/design/desktop-web.md §10; owner
// decision 4): at 1440 × 900 the web app gets the sidebar and master–detail, while a native build
// (Android tablet, iOS) keeps exactly the phone tree: tab bar, no sidebar, no desktop routes.
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import App from '../../App';
import { initI18n } from '../../i18n';
import { createFakePlatform } from '../../services/platform/platform.fake';
import type { Platform } from '../../services/platform/types';
import { createFakeScanner } from '../../services/scanner/scanner.fake';
import { testBoot } from '../../test/boot';
import { mockViewport } from '../../test/viewport';
import { setAppMode } from '../theme/mode';

let viewport: ReturnType<typeof mockViewport>;

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  viewport = mockViewport(1440, 900);
});

afterEach(() => {
  viewport.restore();
  window.history.pushState({}, '', '/');
  delete document.documentElement.dataset['layout'];
});

function renderApp(platform: Platform, path = '/tabs/dashboard') {
  setAppMode('md');
  window.history.pushState({}, '', path);
  const services = { platform: createFakePlatform({ platform }), scanner: createFakeScanner() };
  render(<App services={services} boot={testBoot({ onboarded: true }).boot} />);
}

describe('desktop web layout gate at 1440 × 900', () => {
  it('gives the web app the sidebar and the in-content page title', async () => {
    renderApp('web');
    expect(await screen.findByTestId('side-nav', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(document.documentElement.dataset['layout']).toBe('wide');
    expect(screen.queryByTestId('scan-fab')).toBeNull();
  });

  it.each(['android', 'ios'] as const)('keeps the %s app on the phone layout', async (platform) => {
    renderApp(platform);
    await screen.findByTestId('page-dashboard');
    expect(screen.getByTestId('nav-bar')).toBeInTheDocument();
    expect(screen.getByTestId('scan-fab')).toBeInTheDocument();
    // Give a lazy chunk the time it would need to appear: it must not.
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByTestId('side-nav')).toBeNull();
    expect(document.documentElement.hasAttribute('data-layout')).toBe(false);
  });

  it('keeps a native build on the phone route for an item (a pushed page, not a pane)', async () => {
    renderApp('android', '/tabs/inventory/p_missing');
    await waitFor(() => expect(screen.getByTestId('page-item')).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.queryByTestId('detail-pane')).toBeNull();
  });
});
