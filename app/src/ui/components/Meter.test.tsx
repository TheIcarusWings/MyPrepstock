// SPDX-License-Identifier: GPL-3.0-only
import { act, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n } from '../../i18n';
import { createFakeServices } from '../../services/services.fake';
import { createFakeClock } from '../../test/fakeClock';
import { ServicesProvider } from '../hooks/useServices';
import { Meter, meterPercent } from './Meter';
import { OfflineIndicator } from './OfflineIndicator';

beforeAll(async () => {
  await initI18n('en');
});

describe('Meter', () => {
  it('is an image with the given name and a fill of value × 100 %', () => {
    render(<Meter value={0.75} label="52.5 of 70 litres" />);
    const meter = screen.getByRole('img', { name: '52.5 of 70 litres' });
    expect(meter.querySelector('i')).toHaveStyle({ width: '75%' });
  });

  it('clamps to 0..100 and reads NaN as empty', () => {
    expect(meterPercent(1.4)).toBe(100);
    expect(meterPercent(-1)).toBe(0);
    expect(meterPercent(Number.NaN)).toBe(0);
    expect(meterPercent(32480 / 37800)).toBe(86);
  });
});

describe('OfflineIndicator', () => {
  function setup(online: boolean) {
    const services = createFakeServices(createFakeClock(), { platform: { online } });
    const platform = services.platform;
    render(
      <ServicesProvider services={services}>
        <OfflineIndicator label="Offline. Everything works." />
      </ServicesProvider>,
    );
    return platform;
  }

  it('renders nothing while online', () => {
    setup(true);
    expect(screen.queryByTestId('offline-indicator')).toBeNull();
  });

  it('shows the word and the full sentence while offline, and goes away when back online', () => {
    const platform = setup(false);
    const indicator = screen.getByRole('status');
    expect(indicator).toHaveTextContent('Offline');
    expect(indicator).toHaveTextContent('Offline. Everything works.');
    act(() => platform.setOnline(true));
    expect(screen.queryByTestId('offline-indicator')).toBeNull();
  });
});
