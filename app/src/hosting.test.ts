// SPDX-License-Identifier: GPL-3.0-only
// The self-hosted build flag (ADR-0012 §5): the public build names its host, a self-hosted one
// names none. The built bundle itself is checked by selfhost/test/smoke.sh.
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('hosting', () => {
  it('the public build names app.myprepstock.com', async () => {
    vi.stubEnv('VITE_SELF_HOSTED', '');
    const m = await import('./hosting');
    expect(m.SELF_HOSTED).toBe(false);
    expect(m.APP_HOST).toBe('app.myprepstock.com');
  });

  it('VITE_SELF_HOSTED=1 names no host, and the label reader files come from this origin', async () => {
    vi.stubEnv('VITE_SELF_HOSTED', '1');
    const m = await import('./hosting');
    expect(m.SELF_HOSTED).toBe(true);
    expect(m.APP_HOST).toBe('');
    const { OCR_ORIGIN } = await import('./services/labelReader/assets.native');
    expect(OCR_ORIGIN).toBe(globalThis.location.origin);
  });
});
