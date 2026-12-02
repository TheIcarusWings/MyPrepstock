// SPDX-License-Identifier: GPL-3.0-only
// The web side of the shopping list's platform calls (docs/design/shopping-list.md SL 7, SL 10, SL 16
// items 25 and 26): the Screen Wake Lock API where the browser has it (else nothing), and share as
// text through `navigator.share`, else the clipboard.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard, createWakeLock, createWebPlatform } from './platform.web';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('keepAwake on the web (Screen Wake Lock API)', () => {
  it('asks for the screen lock once, releases it, and says false where there is no API', async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ released: false, release }));
    const lock = createWakeLock({ wakeLock: { request } });
    expect(await lock(true)).toBe(true);
    expect(await lock(true)).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(await lock(false)).toBe(false);
    expect(release).toHaveBeenCalledTimes(1);
    expect(await createWakeLock({})(true)).toBe(false);
    const refused = createWakeLock({ wakeLock: { request: async () => Promise.reject(new DOMException('no', 'NotAllowedError')) } });
    expect(await refused(true)).toBe(false);
  });
});

describe('shareText on the web', () => {
  it('uses the share sheet when the browser has one; a dismissed sheet is a cancel', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share });
    const p = createWebPlatform();
    expect(await p.shareText('- Water', 'Shopping list')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: '- Water', title: 'Shopping list' });
    share.mockRejectedValueOnce(new DOMException('cancel', 'AbortError'));
    expect(await p.shareText('- Water')).toBe('cancelled');
  });

  it('copies the text where there is no share sheet', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    const p = createWebPlatform();
    expect(await p.shareText('- Water')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('- Water');
    expect(await copyToClipboard('x')).toBe(true);
  });
});
