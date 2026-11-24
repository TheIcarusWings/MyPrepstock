// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it, vi } from 'vitest';
import { createServices } from '../index';
import { detectPlatform } from './detect';
import { createFakePlatform } from './platform.fake';
import { createWebPlatform } from './platform.web';

describe('detectPlatform', () => {
  it('reads Capacitor.getPlatform() when injected, else web', () => {
    expect(detectPlatform({ Capacitor: { getPlatform: () => 'ios' } })).toBe('ios');
    expect(detectPlatform({ Capacitor: { getPlatform: () => 'android' } })).toBe('android');
    expect(detectPlatform({ Capacitor: { getPlatform: () => 'web' } })).toBe('web');
    expect(detectPlatform({})).toBe('web');
  });
});

describe('web PlatformService', () => {
  it('reports platform, version and capabilities', () => {
    const p = createWebPlatform();
    expect(p.platform).toBe('web');
    expect(p.appVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(p.buildNumber).toBe('1');
    expect(p.capabilities).toMatchObject({
      systemNotifications: false,
      snapshotFiles: false,
      tips: false,
      // §10.7 rule 6: the PWA shows no support row at all.
      donationLink: false,
    });
  });

  it('follows navigator.onLine and the online/offline events', () => {
    const p = createWebPlatform();
    const seen: boolean[] = [];
    const off = p.onOnlineChange((online) => seen.push(online));
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    off();
    window.dispatchEvent(new Event('offline'));
    expect(seen).toEqual([false, true]);
    expect(typeof p.isOnline()).toBe('boolean');
  });

  it('onResume fires when the page becomes visible', () => {
    const p = createWebPlatform();
    const resume = vi.fn();
    const pause = vi.fn();
    const offResume = p.onResume(resume);
    const offPause = p.onPause(pause);
    document.dispatchEvent(new Event('visibilitychange')); // jsdom: visible
    expect(resume).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
    offResume();
    offPause();
  });

  it('the no-op members resolve and do not throw', async () => {
    const p = createWebPlatform();
    expect(() => p.haptic('success')).not.toThrow();
    expect(() => p.setStatusBarStyle('dark')).not.toThrow();
    expect(() => p.hideSplash()).not.toThrow();
    await expect(p.openAppSettings()).resolves.toBeUndefined();
    expect(p.onBackButton(() => true)()).toBeUndefined();
  });

  it('openExternal opens a new tab without opener access', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await createWebPlatform().openExternal('https://openfoodfacts.org');
    expect(open).toHaveBeenCalledWith('https://openfoodfacts.org', '_blank', 'noopener,noreferrer');
    open.mockRestore();
  });
});

describe('fake PlatformService', () => {
  it('is deterministic and controllable', async () => {
    const p = createFakePlatform({ platform: 'android', online: false });
    expect(p.platform).toBe('android');
    expect(p.isOnline()).toBe(false);

    const online = vi.fn();
    p.onOnlineChange(online);
    p.setOnline(true);
    expect(p.isOnline()).toBe(true);
    expect(online).toHaveBeenCalledWith(true);

    const resume = vi.fn();
    p.onResume(resume);
    p.emitResume();
    expect(resume).toHaveBeenCalled();

    const outer = vi.fn(() => false);
    const top = vi.fn(() => true);
    p.onBackButton(outer);
    const off = p.onBackButton(top);
    expect(p.pressBack()).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    off();
    expect(p.pressBack()).toBe(false);
    expect(outer).toHaveBeenCalled();

    p.haptic('warning');
    p.setStatusBarStyle('light');
    p.hideSplash();
    await p.openExternal('https://example.org');
    await expect(p.shareFile('a.json', '{}', 'application/json')).resolves.toBe('shared');
    expect(p.calls).toMatchObject({
      haptics: ['warning'],
      statusBar: ['light'],
      splashHidden: 1,
      opened: ['https://example.org'],
      shared: [{ fileName: 'a.json', mimeType: 'application/json' }],
    });
  });
});

describe('createServices', () => {
  it('uses the web implementation on the web', async () => {
    const services = await createServices('web');
    expect(services.platform.platform).toBe('web');
  });

  it('loads the native implementation through a dynamic import on iOS and Android', async () => {
    const ios = await createServices('ios');
    expect(ios.platform.platform).toBe('ios');
    expect(ios.platform.capabilities).toMatchObject({ tips: true, donationLink: false });
    const android = await createServices('android');
    expect(android.platform.platform).toBe('android');
    expect(android.platform.capabilities).toMatchObject({ tips: false, donationLink: true });
  });

  it('?fake=platform selects the fake', async () => {
    const services = await createServices('web', { fake: new Set(['platform']) });
    expect(services.platform).toHaveProperty('setOnline');
  });
});
