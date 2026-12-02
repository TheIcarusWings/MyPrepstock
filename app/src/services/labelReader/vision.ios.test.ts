// SPDX-License-Identifier: GPL-3.0-only
// loadVisionPlugin must settle: Capacitor's plugin proxy answers every property, `then` included,
// so a promise resolved with the proxy itself never settles (the "Read from label" sheet hung on
// iOS). The proxy here behaves like Capacitor's: any property is a method returning a promise.
import { describe, expect, it, vi } from 'vitest';

const calls: Array<{ method: string; args: unknown[] }> = [];

vi.mock('@capacitor/core', () => ({
  registerPlugin: () =>
    new Proxy(
      {},
      {
        get: (_target, prop) => (...args: unknown[]) => {
          calls.push({ method: String(prop), args });
          if (prop === 'supportedLanguages') return Promise.resolve({ languages: ['en-US'] });
          if (prop === 'recognize') return Promise.resolve({ lines: [] });
          // Like Capacitor: an unknown method rejects its own promise and never calls resolve/reject.
          return Promise.reject(new Error(`${String(prop)} is not implemented`));
        },
      },
    ),
}));

describe('loadVisionPlugin', () => {
  it('settles and forwards both methods to the native plugin', async () => {
    const { loadVisionPlugin } = await import('./vision.ios');
    const plugin = await Promise.race([
      loadVisionPlugin(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('loadVisionPlugin never settled')), 1000)),
    ]);
    await expect(plugin.supportedLanguages()).resolves.toEqual({ languages: ['en-US'] });
    await expect(plugin.recognize({ image: 'abc', languages: ['en-US'] })).resolves.toEqual({ lines: [] });
    expect(calls.map((c) => c.method)).toEqual(['supportedLanguages', 'recognize']);
  });
});
