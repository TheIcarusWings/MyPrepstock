// SPDX-License-Identifier: GPL-3.0-only
// UI tests of the Scan screen: R1-R3 (16.3), O2 (16.2), E1 manual entry (16.4), torch and the
// detect callback (10.1). The scanner and platform are the deterministic fakes.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../../../i18n';
import { createFakePlatform, type FakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner, type FakeScanner } from '../../../services/scanner/scanner.fake';
import { createFakeServices } from '../../../services/services.fake';
import { createFakeClock } from '../../../test/fakeClock';
import type { FakeScannerOptions } from '../../../services/scanner/scanner.fake';
import { ServicesProvider } from '../../hooks/useServices';
import type { AppMode } from '../../theme/mode';
import { ManualEntryForm } from './ManualEntryForm';
import { ScanScreen, type ScanScreenProps } from './ScanScreen';

beforeAll(async () => {
  await initI18n('en');
});

/** The full aggregate of fakes, with this test's platform and scanner. */
const withFakes = (platform: FakePlatform, scanner: FakeScanner) => ({
  ...createFakeServices(createFakeClock()),
  platform,
  scanner,
});

interface Setup {
  scanner?: FakeScannerOptions;
  online?: boolean;
  openAppSettings?: boolean;
  mode?: AppMode;
  props?: Partial<ScanScreenProps>;
}

function setup({
  scanner: so,
  online = true,
  openAppSettings = false,
  mode = 'ios',
  props,
}: Setup = {}) {
  const scanner: FakeScanner = createFakeScanner(so);
  const platform: FakePlatform = createFakePlatform({ online, capabilities: { openAppSettings } });
  const view = render(
    <ServicesProvider services={withFakes(platform, scanner)}>
      <ScanScreen active mode={mode} {...props} />
    </ServicesProvider>,
  );
  return { scanner, platform, view };
}

describe('R1: camera not yet asked', () => {
  it('opens the camera straight away so the system prompt shows over the viewfinder', async () => {
    const { scanner } = setup({ scanner: { permission: 'prompt' } });
    await waitFor(() => expect(scanner.state.active).toBe(true));
    expect(screen.getByRole('img', { name: /viewfinder/i })).toBeInTheDocument();
    expect(screen.getByText('Point at the barcode on the pack')).toBeInTheDocument();
    expect(scanner.state.preloads).toBe(1);
    // Rule 11: both secondary actions are always there.
    expect(screen.getByRole('button', { name: 'Enter barcode manually' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add without barcode' })).toBeInTheDocument();
  });
});

describe('R2: camera denied', () => {
  it('shows "Camera access is off" with Open Settings where the platform can open them', async () => {
    const { platform } = setup({
      scanner: { startError: 'permissionDenied' },
      openAppSettings: true,
    });
    expect(await screen.findByText('Camera access is off')).toBeInTheDocument();
    expect(
      screen.getByText(
        'MyPrepstock uses the camera only to read barcodes. No photos are taken and nothing is uploaded.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/turn it on in Settings/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(platform.calls.appSettingsOpened).toBe(1);
    expect(screen.getByRole('button', { name: 'Enter barcode manually' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add without barcode' })).toBeInTheDocument();
  });

  it('on the PWA, hides Open Settings and names the browser site settings', async () => {
    setup({ scanner: { startError: 'permissionDenied' }, openAppSettings: false });
    expect(await screen.findByText('Camera access is off')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Settings' })).toBeNull();
    expect(screen.getByText(/browser's site settings/)).toBeInTheDocument();
  });

  it('does not open the camera when the permission is already denied', async () => {
    const { scanner } = setup({ scanner: { permission: 'denied' } });
    expect(await screen.findByText('Camera access is off')).toBeInTheDocument();
    expect(scanner.state.starts).toBe(0);
  });

  it('asks again when the app comes back from Settings', async () => {
    const { scanner, platform } = setup({ scanner: { startError: 'permissionDenied' } });
    await screen.findByText('Camera access is off');
    act(() => {
      platform.emitPause();
      platform.emitResume();
    });
    await waitFor(() => expect(scanner.state.starts).toBe(2));
  });
});

describe('R3: no camera, camera in use, engine failed', () => {
  it.each([
    ['noCamera', 'No camera available'],
    ['cameraInUse', 'The camera is busy'],
    ['engineFailed', 'The barcode reader could not start'],
  ] as const)('%s: own sentence, manual entry only', async (error, title) => {
    setup({ scanner: { startError: error }, openAppSettings: true });
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByTestId(`scan-error-${error}`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Settings' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Enter barcode manually' })).toBeInTheDocument();
  });

  it('no camera API at all (permission unavailable) is R3', async () => {
    setup({ scanner: { permission: 'unavailable' } });
    expect(await screen.findByText('No camera available')).toBeInTheDocument();
  });
});

describe('O2: offline', () => {
  it('shows the Offline chip and card on iOS only while offline', async () => {
    const { platform } = setup({ online: false });
    expect(screen.getByTestId('scan-offline-chip')).toHaveAccessibleName(
      'Offline. Scanning works. Known products fill in from this phone.',
    );
    expect(screen.getByTestId('scan-offline-card')).toHaveTextContent(
      'Scanning works offline. Products you have scanned before fill in from this phone.',
    );
    act(() => platform.setOnline(true));
    expect(screen.queryByTestId('scan-offline-chip')).toBeNull();
    expect(screen.queryByTestId('scan-offline-card')).toBeNull();
  });

  it('md: card only, with the Android wording', async () => {
    setup({ online: false, mode: 'md' });
    expect(screen.queryByTestId('scan-offline-chip')).toBeNull();
    expect(screen.getByTestId('scan-offline-card')).toHaveTextContent('You are offline.');
  });
});

describe('detection', () => {
  it('calls onDetected once, pauses, and resumes when told to', async () => {
    const onDetected = vi.fn();
    const { scanner } = setup({ props: { onDetected } });
    await waitFor(() => expect(scanner.state.active).toBe(true));
    act(() => {
      scanner.emit('4006381333931');
    });
    expect(onDetected).toHaveBeenCalledTimes(1);
    expect(onDetected.mock.calls[0]![0]).toEqual({
      barcode: '4006381333931',
      format: 'ean_13',
      source: 'camera',
      checkDigitValid: true,
    });
    expect(scanner.state.paused).toBe(true);
    const resume = onDetected.mock.calls[0]![1] as () => void;
    act(() => resume());
    await waitFor(() => expect(scanner.state.paused).toBe(false));
  });

  it('without a callback (before the add flow is wired) shows the read code', async () => {
    const { scanner } = setup();
    await waitFor(() => expect(scanner.state.active).toBe(true));
    act(() => {
      scanner.emit('96385074', 'ean_8');
    });
    expect(screen.getByTestId('scan-result')).toHaveTextContent('Barcode read: 96385074');
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    await waitFor(() => expect(scanner.state.paused).toBe(false));
  });

  it('releases the camera when the screen becomes inactive', async () => {
    const scanner = createFakeScanner();
    const platform = createFakePlatform();
    const ui = (active: boolean) => (
      <ServicesProvider services={withFakes(platform, scanner)}>
        <ScanScreen active={active} mode="ios" />
      </ServicesProvider>
    );
    const { rerender } = render(ui(true));
    await waitFor(() => expect(scanner.state.active).toBe(true));
    rerender(ui(false));
    expect(scanner.state).toMatchObject({ active: false, stops: 1 });
  });
});

describe('torch', () => {
  it('is hidden when the track has no torch', async () => {
    const { scanner } = setup({ scanner: { torch: false } });
    await waitFor(() => expect(scanner.state.active).toBe(true));
    expect(screen.queryByTestId('scan-torch')).toBeNull();
  });

  it('toggles where supported', async () => {
    const { scanner } = setup({ scanner: { torch: true } });
    const button = await screen.findByRole('button', { name: 'Turn torch on' });
    fireEvent.click(button);
    await waitFor(() => expect(scanner.state.torch).toBe(true));
    expect(await screen.findByRole('button', { name: 'Turn torch off' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('E1: manual entry', () => {
  function form() {
    const onSubmit = vi.fn();
    render(<ManualEntryForm onSubmit={onSubmit} />);
    const input = screen.getByLabelText('Barcode number');
    const type = (value: string) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    };
    return { onSubmit, input, type };
  }

  it('accepts a valid code, spaces and hyphens allowed', () => {
    const { onSubmit, type } = form();
    type('4006381 333931');
    expect(onSubmit).toHaveBeenCalledWith('4006381333931', true);
  });

  it('a bad check digit shows the inline error and offers "Use it anyway"', () => {
    const { onSubmit, input, type } = form();
    type('4006381333932');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That does not look like a barcode. Check the number under the bars.',
    );
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Use it anyway' }));
    expect(onSubmit).toHaveBeenCalledWith('4006381333932', false);
  });

  it('too short or not digits: the error without "Use it anyway"', () => {
    const { onSubmit, type } = form();
    type('12345');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use it anyway' })).toBeNull();
    type('abcdefgh');
    expect(screen.queryByRole('button', { name: 'Use it anyway' })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('editing the number clears the error', () => {
    const { input, type } = form();
    type('12345');
    fireEvent.change(input, { target: { value: '123456' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Continue is disabled while the field is empty', () => {
    form();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});
