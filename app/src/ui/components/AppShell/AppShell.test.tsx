// SPDX-License-Identifier: GPL-3.0-only
// The two navigation structures of docs/architecture.md 11.5 / 12.3, rendered through the real App.
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App from '../../../App';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import { setAppMode, type AppMode } from '../../theme/mode';

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  await setLanguage('en');
});

async function renderApp(mode: AppMode, path = '/') {
  setAppMode(mode);
  window.history.pushState({}, '', path);
  const platform = createFakePlatform();
  render(<App services={{ platform, scanner: createFakeScanner() }} />);
  await screen.findByTestId('page-dashboard');
  return platform;
}

describe('iOS mode: tab bar with a centre Scan tab', () => {
  it('renders Dashboard / Inventory / Scan / Expiring / Settings, Scan in the middle, and no FAB', async () => {
    await renderApp('ios');
    const bar = screen.getByTestId('tab-bar');
    const tabs = Array.from(bar.querySelectorAll('ion-tab-button')).map((el) =>
      el.getAttribute('tab'),
    );
    expect(tabs).toEqual(['dashboard', 'inventory', 'scan', 'expiring', 'settings']);
    expect(tabs[2]).toBe('scan');
    expect(screen.queryByTestId('nav-bar')).toBeNull();
    expect(screen.queryByTestId('scan-fab')).toBeNull();
  });

  it('labels the tabs in English', async () => {
    await renderApp('ios');
    const bar = screen.getByTestId('tab-bar');
    expect(bar.textContent).toContain('Dashboard');
    expect(bar.textContent).toContain('Scan');
    expect(bar.textContent).toContain('Expiring');
  });

  it('shows the placeholder title and empty message', async () => {
    await renderApp('ios');
    expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0);
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
  });

  it('sends /scan to the Scan tab (Scan is a tab on iOS)', async () => {
    setAppMode('ios');
    window.history.pushState({}, '', '/scan');
    render(<App services={{ platform: createFakePlatform(), scanner: createFakeScanner() }} />);
    await screen.findByTestId('page-scan');
    await waitFor(() => expect(window.location.pathname).toBe('/tabs/scan'));
  });
});

describe('md mode: navigation bar plus a Scan FAB', () => {
  it('renders four destinations without Scan, and the extended Scan FAB on the Dashboard', async () => {
    await renderApp('md');
    const bar = screen.getByTestId('nav-bar');
    const tabs = Array.from(bar.querySelectorAll('ion-tab-button')).map((el) =>
      el.getAttribute('tab'),
    );
    expect(tabs).toEqual(['dashboard', 'inventory', 'expiring', 'settings']);
    expect(screen.queryByTestId('tab-bar')).toBeNull();
    expect(screen.getByTestId('scan-fab')).toHaveTextContent('Scan');
  });

  it('opens Scan full screen from the FAB', async () => {
    await renderApp('md');
    screen.getByTestId('scan-fab').click();
    await screen.findByTestId('page-scan');
    expect(window.location.pathname).toBe('/scan');
    await waitFor(() => expect(screen.queryByTestId('scan-fab')).toBeNull());
  });

  it('translates the labels to pt-PT', async () => {
    await setLanguage('pt-PT');
    await renderApp('md');
    expect(screen.getByTestId('nav-bar').textContent).toContain('Validades');
    expect(screen.getByTestId('scan-fab')).toHaveTextContent('Ler código');
  });
});

describe('start-up gate', () => {
  it('hides the splash once ready', async () => {
    const platform = await renderApp('md');
    await waitFor(() => expect(platform.calls.splashHidden).toBe(1));
  });
});
