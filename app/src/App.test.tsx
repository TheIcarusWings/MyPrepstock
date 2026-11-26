// SPDX-License-Identifier: GPL-3.0-only
// The start-up gate's screens (docs/architecture.md 11.4, 16.4): E12 with Retry and Export, E13,
// E15, and the Restore screen leading to the app.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App, { type Boot } from './App';
import { bootApp } from './boot';
import { initI18n } from './i18n';
import { createFakeSnapshotFiles } from './services/backup/files.fake';
import { createFakeHttp } from './services/off/off.fake';
import { createFakePlatform } from './services/platform/platform.fake';
import { createFakeScanner } from './services/scanner/scanner.fake';
import { countingIds } from './test/dataHarness';
import { createFakeClock } from './test/fakeClock';
import { makeDb } from './test/makeDb';
import { setAppMode } from './ui/theme/mode';

beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});

afterEach(() => {
  window.history.pushState({}, '', '/');
});

const base = () => ({ platform: createFakePlatform(), scanner: createFakeScanner() });

describe('start-up errors', () => {
  it('E12: Retry runs the start-up again; Export shares what can be read', async () => {
    const exportReadable = vi.fn(async () => 'shared' as const);
    const boot = vi.fn<Boot>(async () => ({
      kind: 'error',
      error: 'upgradeFailed',
      exportReadable,
    }));
    const services = base();
    render(<App services={services} boot={boot} />);
    await screen.findByText('Could not update your data');
    await waitFor(() => expect(services.platform.calls.splashHidden).toBe(1));
    fireEvent.click(screen.getByText('Export what can be read'));
    await waitFor(() => expect(exportReadable).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => expect(boot).toHaveBeenCalledTimes(2));
  });

  it('E13 and E15 are blocking messages', async () => {
    const view = render(
      <App services={base()} boot={async () => ({ kind: 'error', error: 'newerVersion' })} />,
    );
    await screen.findByText('This data was saved by a newer version');
    view.unmount();
    render(<App services={base()} boot={async () => ({ kind: 'error', error: 'unavailable' })} />);
    await screen.findByText('Your browser is not letting MyPrepstock store data');
  });
});

describe('Restore screen', () => {
  it('shows the safety copy and restores into the app', async () => {
    const files = createFakeSnapshotFiles(() => '2026-11-23T20:00:00.000Z');
    const opts = () => ({
      db: makeDb(),
      clock: createFakeClock('2026-11-23T20:00:00.000Z'),
      newId: countingIds(),
      files,
      offHttp: createFakeHttp(),
      storage: null,
    });
    const first = await bootApp(base(), { ...opts(), seed: 'sample' });
    if (first.kind !== 'ready') throw new Error(first.kind);
    await first.services.backup.flush();

    render(<App services={base()} boot={(b) => bootApp(b, opts())} />);
    await screen.findByText('We found a safety copy');
    expect(screen.getByText(/^From .*2026 · 20 products, 25 batches$/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Restore'));
    await screen.findByTestId('page-dashboard');
  });

  it('"Start fresh" asks first; Go back returns to the safety copy (m8)', async () => {
    const files = createFakeSnapshotFiles(() => '2026-11-23T20:00:00.000Z');
    const opts = () => ({
      db: makeDb(),
      clock: createFakeClock('2026-11-23T20:00:00.000Z'),
      newId: countingIds(),
      files,
      offHttp: createFakeHttp(),
      storage: null,
    });
    const first = await bootApp(base(), { ...opts(), seed: 'sample' });
    if (first.kind !== 'ready') throw new Error(first.kind);
    await first.services.backup.flush();

    render(<App services={base()} boot={(b) => bootApp(b, opts())} />);
    await screen.findByText('We found a safety copy');
    fireEvent.click(screen.getByText('Start fresh'));
    await screen.findByText('Start without your items?');
    expect(screen.queryByTestId('page-welcome')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Go back'));
    await screen.findByText('We found a safety copy');

    fireEvent.click(screen.getByText('Start fresh'));
    fireEvent.click(await screen.findByText('Start fresh anyway'));
    await screen.findByTestId('page-welcome');
    expect(files.files.has('latest.json')).toBe(true);
  });
});
