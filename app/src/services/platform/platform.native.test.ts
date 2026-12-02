// SPDX-License-Identifier: GPL-3.0-only
// Native PlatformService (section 10.8) against mocked Capacitor plugins.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event?: unknown) => void;
const listeners = new Map<string, Set<Listener>>();
const emit = (name: string, event?: unknown) => listeners.get(name)?.forEach((cb) => cb(event));

const mocks = vi.hoisted(() => ({
  getInfo: vi.fn(),
  minimizeApp: vi.fn(),
  rmdir: vi.fn(),
  writeFile: vi.fn(),
  selectionStart: vi.fn(),
  selectionChanged: vi.fn(),
  selectionEnd: vi.fn(),
  notification: vi.fn(),
  share: vi.fn(),
  hide: vi.fn(),
  setStyle: vi.fn(),
  openSettings: vi.fn(),
  keepAwake: vi.fn(),
  allowSleep: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: (name: string) =>
    name === 'AppSettings'
      ? { open: mocks.openSettings }
      : name === 'KeepAwake'
        ? { keepAwake: mocks.keepAwake, allowSleep: mocks.allowSleep }
        : {},
}));
vi.mock('@capacitor/app', () => ({
  App: {
    getInfo: mocks.getInfo,
    minimizeApp: mocks.minimizeApp,
    addListener: async (name: string, cb: Listener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)?.add(cb);
      return { remove: async () => void listeners.get(name)?.delete(cb) };
    },
  },
}));
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { rmdir: mocks.rmdir, writeFile: mocks.writeFile },
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}));
vi.mock('@capacitor/haptics', () => ({
  Haptics: {
    selectionStart: mocks.selectionStart,
    selectionChanged: mocks.selectionChanged,
    selectionEnd: mocks.selectionEnd,
    notification: mocks.notification,
  },
  NotificationType: { Success: 'SUCCESS', Warning: 'WARNING' },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: mocks.share } }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide: mocks.hide } }));
vi.mock('@capacitor/status-bar', () => ({
  StatusBar: { setStyle: mocks.setStyle },
  Style: { Light: 'LIGHT', Dark: 'DARK' },
}));

const { createNativePlatform, NATIVE_CAPABILITIES } = await import('./platform.native');

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  listeners.clear();
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.getInfo.mockResolvedValue({ version: '1.2.3', build: '45' });
  mocks.rmdir.mockResolvedValue(undefined);
  mocks.writeFile.mockResolvedValue({ uri: 'file:///cache/share/backup.json' });
  mocks.share.mockResolvedValue({});
  [
    mocks.minimizeApp,
    mocks.selectionStart,
    mocks.selectionChanged,
    mocks.selectionEnd,
    mocks.notification,
    mocks.hide,
    mocks.setStyle,
    mocks.openSettings,
    mocks.keepAwake,
    mocks.allowSleep,
  ].forEach((m) => m.mockResolvedValue(undefined));
});

describe('shopping list (docs/design/shopping-list.md SL 7, SL 10)', () => {
  it('keepAwake calls the local KeepAwake plugin and reports whether the screen is held', async () => {
    const p = await createNativePlatform('android');
    expect(await p.keepAwake(true)).toBe(true);
    expect(mocks.keepAwake).toHaveBeenCalledTimes(1);
    expect(await p.keepAwake(false)).toBe(false);
    expect(mocks.allowSleep).toHaveBeenCalledTimes(1);
    mocks.keepAwake.mockRejectedValueOnce(new Error('not implemented on web'));
    expect(await p.keepAwake(true)).toBe(false);
  });

  it('shareText hands plain text to the share sheet; a cancel is a cancel', async () => {
    const p = await createNativePlatform('ios');
    expect(await p.shareText('Shopping list\n- Water', 'Shopping list')).toBe('shared');
    expect(mocks.share).toHaveBeenCalledWith({ text: 'Shopping list\n- Water', title: 'Shopping list', dialogTitle: 'Shopping list' });
    mocks.share.mockRejectedValueOnce(new Error('Share canceled'));
    expect(await p.shareText('x')).toBe('cancelled');
  });
});

describe('native PlatformService', () => {
  it('reads version and build from App.getInfo and empties the share cache', async () => {
    const p = await createNativePlatform('android');
    expect(p.platform).toBe('android');
    expect(p.appVersion).toBe('1.2.3');
    expect(p.buildNumber).toBe('45');
    expect(p.capabilities).toEqual(NATIVE_CAPABILITIES.android);
    expect(mocks.rmdir).toHaveBeenCalledWith({
      path: 'share',
      directory: 'CACHE',
      recursive: true,
    });
  });

  it('keeps the build-time version when App.getInfo fails', async () => {
    mocks.getInfo.mockRejectedValue(new Error('not implemented'));
    const p = await createNativePlatform('ios');
    expect(p.appVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(p.buildNumber).toBe('1');
    expect(p.capabilities.tips).toBe(true);
  });

  it('maps resume and pause to the App lifecycle events, and unsubscribes', async () => {
    const p = await createNativePlatform('ios');
    const resume = vi.fn();
    const pause = vi.fn();
    const offResume = p.onResume(resume);
    p.onPause(pause);
    await flush();
    emit('resume');
    emit('pause');
    expect(resume).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledTimes(1);
    offResume();
    await flush();
    emit('resume');
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('back button: newest handler first; declined → minimise; no handlers → history back', async () => {
    const p = await createNativePlatform('android');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    const outer = vi.fn(() => false);
    const top = vi.fn(() => true);
    const offOuter = p.onBackButton(outer);
    const offTop = p.onBackButton(top);
    await flush();

    emit('backButton', { canGoBack: true });
    expect(top).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();

    // The shell declined (Dashboard root): the app is minimised even with WebView history.
    offTop();
    emit('backButton', { canGoBack: true });
    expect(outer).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
    expect(mocks.minimizeApp).toHaveBeenCalledTimes(1);

    // Start-up screens (no shell yet): the WebView history, else minimise.
    offOuter();
    emit('backButton', { canGoBack: true });
    expect(back).toHaveBeenCalledTimes(1);
    emit('backButton', { canGoBack: false });
    expect(mocks.minimizeApp).toHaveBeenCalledTimes(2);
    back.mockRestore();
  });

  it('haptics map to selection and notification feedback', async () => {
    const p = await createNativePlatform('ios');
    p.haptic('selection');
    p.haptic('success');
    p.haptic('warning');
    await flush();
    expect(mocks.selectionStart).toHaveBeenCalled();
    expect(mocks.selectionChanged).toHaveBeenCalled();
    expect(mocks.selectionEnd).toHaveBeenCalled();
    expect(mocks.notification).toHaveBeenCalledWith({ type: 'SUCCESS' });
    expect(mocks.notification).toHaveBeenCalledWith({ type: 'WARNING' });
  });

  it('shareFile writes to the share cache, then opens the share sheet', async () => {
    const p = await createNativePlatform('android');
    await expect(p.shareFile('backup.json', '{"a":1}', 'application/json')).resolves.toBe('shared');
    expect(mocks.writeFile).toHaveBeenCalledWith({
      path: 'share/backup.json',
      data: '{"a":1}',
      directory: 'CACHE',
      encoding: 'utf8',
      recursive: true,
    });
    expect(mocks.share).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file:///cache/share/backup.json'] }),
    );
  });

  it('printHtml shares the HTML sheet as a file (WebViews have no print dialog)', async () => {
    const p = await createNativePlatform('ios');
    await expect(p.printHtml('<p>x</p>', 'sheet.html')).resolves.toBe('shared');
    expect(mocks.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'share/sheet.html', data: '<p>x</p>' }),
    );
  });

  it('shareFile writes a Blob as base64 and strips path separators from the name', async () => {
    const p = await createNativePlatform('ios');
    await p.shareFile(
      '../a/b.pdf',
      new Blob(['hi'], { type: 'application/pdf' }),
      'application/pdf',
    );
    expect(mocks.writeFile).toHaveBeenCalledWith({
      path: 'share/.._a_b.pdf',
      data: btoa('hi'),
      directory: 'CACHE',
      recursive: true,
    });
  });

  it('shareFile reports cancelled and failed', async () => {
    const p = await createNativePlatform('ios');
    mocks.share.mockRejectedValueOnce(new Error('Share canceled'));
    await expect(p.shareFile('a.csv', 'x', 'text/csv')).resolves.toBe('cancelled');
    mocks.share.mockRejectedValueOnce(new Error('boom'));
    await expect(p.shareFile('a.csv', 'x', 'text/csv')).resolves.toBe('failed');
    mocks.writeFile.mockRejectedValueOnce(new Error('disk full'));
    await expect(p.shareFile('a.csv', 'x', 'text/csv')).resolves.toBe('failed');
  });

  it('openExternal uses window.open; openAppSettings uses the local plugin', async () => {
    const p = await createNativePlatform('android');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await p.openExternal('https://world.openfoodfacts.org');
    expect(open).toHaveBeenCalledWith('https://world.openfoodfacts.org', '_blank');
    open.mockRestore();
    await p.openAppSettings();
    expect(mocks.openSettings).toHaveBeenCalledTimes(1);
    mocks.openSettings.mockRejectedValueOnce(new Error('no'));
    await expect(p.openAppSettings()).resolves.toBeUndefined();
  });

  it('status bar follows the app theme and the splash hides on request', async () => {
    const p = await createNativePlatform('ios');
    p.setStatusBarStyle('light');
    p.setStatusBarStyle('dark');
    p.hideSplash();
    expect(mocks.setStyle).toHaveBeenNthCalledWith(1, { style: 'LIGHT' });
    expect(mocks.setStyle).toHaveBeenNthCalledWith(2, { style: 'DARK' });
    expect(mocks.hide).toHaveBeenCalledTimes(1);
  });

  it('a failing plugin never throws into the UI', async () => {
    const p = await createNativePlatform('android');
    mocks.setStyle.mockRejectedValue(new Error('x'));
    mocks.hide.mockRejectedValue(new Error('x'));
    mocks.notification.mockRejectedValue(new Error('x'));
    expect(() => {
      p.setStatusBarStyle('dark');
      p.hideSplash();
      p.haptic('success');
    }).not.toThrow();
    await flush();
  });
});
