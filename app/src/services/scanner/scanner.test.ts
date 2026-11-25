// SPDX-License-Identifier: GPL-3.0-only
// Accept rule, error mapping and the fake (docs/architecture.md 10.1 rules 1, 6, 8; 16.4 E2).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAcceptFilter, normaliseDetected } from './accept';
import { cameraErrorOf, createWebScanner, cropBand } from './scanner.web';
import { createFakeScanner } from './scanner.fake';

const ean = (barcode: string) => ({ barcode, format: 'ean_13' as const });

describe('normaliseDetected', () => {
  it('keeps EAN-13 and EAN-8 as read', () => {
    expect(normaliseDetected('4006381333931', 'ean_13')).toEqual(ean('4006381333931'));
    expect(normaliseDetected('96385074', 'ean_8')).toEqual({
      barcode: '96385074',
      format: 'ean_8',
    });
  });
  it('turns the 13-digit form of a UPC-A back into the 12 printed digits', () => {
    expect(normaliseDetected('0036000291452', 'upc_a')).toEqual({
      barcode: '036000291452',
      format: 'upc_a',
    });
    expect(normaliseDetected('0036000291452', 'ean_13')).toEqual({
      barcode: '036000291452',
      format: 'upc_a',
    });
  });
  it('rejects other formats and non-digits', () => {
    expect(normaliseDetected('hello', 'qr_code')).toBeNull();
    expect(normaliseDetected('12AB', 'ean_13')).toBeNull();
    expect(normaliseDetected('4006381333931', 'code_128')).toBeNull();
  });
});

describe('accept rule', () => {
  it('emits after two consecutive equal frames', () => {
    const f = createAcceptFilter();
    expect(f.push(ean('4006381333931'), 0)).toBeNull();
    expect(f.push(ean('4006381333931'), 100)).toEqual(ean('4006381333931'));
  });
  it('a frame with nothing, or another value, breaks the streak', () => {
    const f = createAcceptFilter();
    f.push(ean('4006381333931'), 0);
    expect(f.push(null, 50)).toBeNull();
    expect(f.push(ean('4006381333931'), 100)).toBeNull();
    expect(f.push(ean('5600000000106'), 150)).toBeNull();
    expect(f.push(ean('5600000000106'), 200)).toEqual(ean('5600000000106'));
  });
  it('ignores a bad check digit silently (E2)', () => {
    const f = createAcceptFilter();
    expect(f.push(ean('4006381333932'), 0)).toBeNull();
    expect(f.push(ean('4006381333932'), 100)).toBeNull();
  });
  it('does not emit the same value again within 3 s', () => {
    const f = createAcceptFilter();
    f.push(ean('4006381333931'), 0);
    expect(f.push(ean('4006381333931'), 100)).not.toBeNull();
    f.push(ean('4006381333931'), 1000);
    expect(f.push(ean('4006381333931'), 2000)).toBeNull();
    // Still in view after the window: emitted again on the next confirmed frame.
    expect(f.push(ean('4006381333931'), 3200)).not.toBeNull();
  });
  it('resetStreak forgets a half-read value', () => {
    const f = createAcceptFilter();
    f.push(ean('4006381333931'), 0);
    f.resetStreak();
    expect(f.push(ean('4006381333931'), 100)).toBeNull();
  });
});

describe('web scanner', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps getUserMedia failures to R2 and R3', () => {
    const err = (name: string) => new DOMException('x', name);
    expect(cameraErrorOf(err('NotAllowedError'))).toBe('permissionDenied');
    expect(cameraErrorOf(err('SecurityError'))).toBe('permissionDenied');
    expect(cameraErrorOf(err('NotFoundError'))).toBe('noCamera');
    expect(cameraErrorOf(err('OverconstrainedError'))).toBe('noCamera');
    expect(cameraErrorOf(err('NotReadableError'))).toBe('cameraInUse');
    expect(cameraErrorOf(new Error('?'))).toBe('noCamera');
  });

  it('crops the central viewfinder band', () => {
    const band = cropBand(1280, 720);
    expect(band.sx + band.sw / 2).toBeLessThanOrEqual(641);
    expect(band.sy + band.sh / 2).toBeLessThanOrEqual(361);
    expect(band.sw).toBeLessThan(1280);
    expect(band.sh).toBeLessThan(720);
  });

  it('reports no camera where getUserMedia does not exist', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: undefined });
    const scanner = createWebScanner();
    expect(await scanner.checkPermission()).toBe('unavailable');
    const result = await scanner.start(document.createElement('video'));
    expect(result).toEqual({ ok: false, error: 'noCamera' });
  });

  it('maps a denied getUserMedia to permissionDenied and asks with the rule-4 constraints', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia },
      permissions: { query: vi.fn().mockResolvedValue({ state: 'prompt' }) },
    });
    const scanner = createWebScanner();
    expect(await scanner.checkPermission()).toBe('prompt');
    const result = await scanner.start(document.createElement('video'));
    expect(result).toEqual({ ok: false, error: 'permissionDenied' });
    expect(getUserMedia).toHaveBeenCalledWith({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  });
});

describe('fake scanner', () => {
  it('delivers only valid codes, pauses after a read and releases on stop', async () => {
    const fake = createFakeScanner({ torch: true });
    const started = await fake.start(document.createElement('video'));
    if (!started.ok) throw new Error('expected a session');
    const seen: string[] = [];
    started.session.onDetect((b) => seen.push(b));
    expect(fake.emit('4006381333932')).toBe(false);
    expect(fake.emit('4006381333931')).toBe(true);
    expect(fake.state.paused).toBe(true);
    expect(fake.emit('96385074')).toBe(false);
    started.session.resume();
    expect(fake.emit('96385074')).toBe(true);
    expect(seen).toEqual(['4006381333931', '96385074']);
    expect(await started.session.setTorch(true)).toBe(true);
    started.session.stop();
    expect(fake.state).toMatchObject({ active: false, stops: 1 });
  });

  it('fails start with the configured error', async () => {
    const fake = createFakeScanner({ startError: 'cameraInUse' });
    expect(await fake.start(document.createElement('video'))).toEqual({
      ok: false,
      error: 'cameraInUse',
    });
  });
});
