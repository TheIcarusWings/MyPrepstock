// SPDX-License-Identifier: GPL-3.0-only
// Native (iOS and Android) PlatformService: docs/architecture.md section 10.8.
// Capacitor plugins are imported dynamically inside this file (section 3.2 rule 3), so the PWA
// bundle carries no native bridge code. This file is only ever loaded through
// `await import('./platform/platform.native')` from services/index.ts.
//
// Every plugin call is guarded: a failed haptic, status-bar or splash call must never break the
// UI, and in unit tests (jsdom) the plugins fall back to their web shims, which may be unimplemented.
import { copyToClipboard } from './platform.web';
import type { Platform, PlatformCapabilities, PlatformService, ShareResult } from './types';

declare const __APP_VERSION__: string;

export const NATIVE_CAPABILITIES: Record<'ios' | 'android', PlatformCapabilities> = {
  ios: {
    systemNotifications: true,
    snapshotFiles: true,
    tips: true,
    donationLink: false,
    openAppSettings: true,
    haptics: true,
    shareFiles: true,
  },
  android: {
    systemNotifications: true,
    snapshotFiles: true,
    tips: false,
    // Shown only when VITE_DONATION_URL is set (section 10.7 rule 6); the UI checks that.
    donationLink: true,
    openAppSettings: true,
    haptics: true,
    shareFiles: true,
  },
};

/** Folder in Directory.Cache that holds files being shared; emptied at start-up (rule 4). */
export const SHARE_DIR = 'share';

/** The app's own local plugin (ios/App/App/AppSettingsPlugin.swift, android …/AppSettingsPlugin.java). */
interface AppSettingsPlugin {
  open(): Promise<void>;
}

/**
 * The app's own local plugin "KeepAwake" (ios/App/App/KeepAwakePlugin.swift: `isIdleTimerDisabled`;
 * android …/KeepAwakePlugin.java: `FLAG_KEEP_SCREEN_ON`). docs/design/shopping-list.md SL 7.
 */
interface KeepAwakePlugin {
  keepAwake(): Promise<void>;
  allowSleep(): Promise<void>;
}

type Unsubscribe = () => void;

function fallbackVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
}

function ignore(promise: Promise<unknown> | undefined): void {
  promise?.catch(() => undefined);
}

/** Wraps an async `addListener` so the returned unsubscribe works even before it resolves. */
function listen(add: () => Promise<{ remove: () => Promise<void> }>): Unsubscribe {
  let removed = false;
  let handle: { remove: () => Promise<void> } | undefined;
  add()
    .then((h) => {
      if (removed) ignore(h.remove());
      else handle = h;
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    if (handle) ignore(handle.remove());
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/** Keeps a file name safe for the cache folder: no path separators, never empty. */
function safeFileName(name: string): string {
  const cleaned = name.replace(/[/\\:*?"<>|]+/g, '_').trim();
  return cleaned.length > 0 ? cleaned : 'file';
}

function isCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel/i.test(message);
}

export async function createNativePlatform(
  platform: Exclude<Platform, 'web'>,
): Promise<PlatformService> {
  const [
    { registerPlugin },
    { App },
    { Filesystem, Directory, Encoding },
    { Haptics, NotificationType },
    { Share },
    { SplashScreen },
    { StatusBar, Style },
  ] = await Promise.all([
    import('@capacitor/core'),
    import('@capacitor/app'),
    import('@capacitor/filesystem'),
    import('@capacitor/haptics'),
    import('@capacitor/share'),
    import('@capacitor/splash-screen'),
    import('@capacitor/status-bar'),
  ]);
  const AppSettings = registerPlugin<AppSettingsPlugin>('AppSettings');
  const KeepAwake = registerPlugin<KeepAwakePlugin>('KeepAwake');

  let appVersion = fallbackVersion();
  let buildNumber = '1';
  try {
    const info = await App.getInfo();
    if (info.version) appVersion = info.version;
    if (info.build) buildNumber = info.build;
  } catch {
    // Web shim in tests: keep the build-time version.
  }

  // Rule 4: the share cache is emptied at start-up. Not awaited: start-up never waits for it.
  ignore(Filesystem.rmdir({ path: SHARE_DIR, directory: Directory.Cache, recursive: true }));

  // Rule 7: back-button handlers, newest first. The first that returns true consumes the press.
  const backHandlers: (() => boolean)[] = [];
  let backListener: Unsubscribe | undefined;
  const ensureBackListener = () => {
    if (backListener) return;
    backListener = listen(() =>
      App.addListener('backButton', ({ canGoBack }) => {
        for (let i = backHandlers.length - 1; i >= 0; i--) {
          if (backHandlers[i]?.()) return;
        }
        // No handler took it: the shell declines on the Dashboard root and on Welcome (AppShell
        // back.ts), where back leaves the app. Before the shell is mounted (start-up screens), the
        // WebView history is the only history there is.
        if (canGoBack && backHandlers.length === 0) window.history.back();
        else ignore(App.minimizeApp());
      }),
    );
  };

  const service: PlatformService = {
    platform,
    appVersion,
    buildNumber,
    capabilities: NATIVE_CAPABILITIES[platform],

    // Rule 1: connectivity is navigator.onLine and the window events on every target.
    isOnline: () => navigator.onLine,
    onOnlineChange(cb) {
      const on = () => cb(true);
      const off = () => cb(false);
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    },

    // Rule 2: lifecycle from @capacitor/app.
    onResume(cb) {
      return listen(() => App.addListener('resume', () => cb()));
    },
    onPause(cb) {
      return listen(() => App.addListener('pause', () => cb()));
    },
    onBackButton(cb) {
      backHandlers.push(cb);
      ensureBackListener();
      return () => {
        const i = backHandlers.indexOf(cb);
        if (i >= 0) backHandlers.splice(i, 1);
      };
    },

    // Rule 3: haptics.
    haptic(kind) {
      try {
        if (kind === 'selection') {
          ignore(
            Haptics.selectionStart()
              .then(() => Haptics.selectionChanged())
              .then(() => Haptics.selectionEnd()),
          );
        } else {
          ignore(
            Haptics.notification({
              type: kind === 'success' ? NotificationType.Success : NotificationType.Warning,
            }),
          );
        }
      } catch {
        // Haptics are feedback only.
      }
    },

    // Rule 4: write to Directory.Cache/share/, then the system share sheet.
    // The OS infers the type from the file extension, so the MIME type is not passed on.
    // CJK inventory sheet: WebViews do not implement window.print(), so the HTML document goes to
    // the share sheet, from where it can be printed or opened in a browser (architecture 10.6).
    async printHtml(html, fileName) {
      return service.shareFile(fileName, html, 'text/html');
    },

    async clearShareCache() {
      const exists = () =>
        Filesystem.stat({ path: SHARE_DIR, directory: Directory.Cache }).then(
          () => true,
          () => false,
        );
      if (!(await exists())) return;
      await Filesystem.rmdir({ path: SHARE_DIR, directory: Directory.Cache, recursive: true });
      if (await exists()) throw new Error('The share cache could not be emptied');
    },

    async shareFile(fileName, data, _mimeType): Promise<ShareResult> {
      let uri: string;
      try {
        const path = `${SHARE_DIR}/${safeFileName(fileName)}`;
        const written =
          typeof data === 'string'
            ? await Filesystem.writeFile({
                path,
                data,
                directory: Directory.Cache,
                encoding: Encoding.UTF8,
                recursive: true,
              })
            : await Filesystem.writeFile({
                path,
                data: await blobToBase64(data),
                directory: Directory.Cache,
                recursive: true,
              });
        uri = written.uri;
      } catch {
        return 'failed';
      }
      try {
        await Share.share({ files: [uri], title: fileName, dialogTitle: fileName });
        return 'shared';
      } catch (error) {
        return isCancel(error) ? 'cancelled' : 'failed';
      }
    },

    // shopping-list.md SL 10: plain text through the share sheet; nothing is sent by the app.
    async shareText(text, title) {
      try {
        await Share.share(title ? { text, title, dialogTitle: title } : { text });
        return 'shared';
      } catch (error) {
        if (isCancel(error)) return 'cancelled';
        return (await copyToClipboard(text)) ? 'copied' : 'failed';
      }
    },
    copyText: copyToClipboard,

    // shopping-list.md SL 7: the screen stays on in the shop (local KeepAwake plugin).
    async keepAwake(on) {
      try {
        if (on) await KeepAwake.keepAwake();
        else await KeepAwake.allowSleep();
        return on;
      } catch {
        return false;
      }
    },

    // Rule 5: window.open, which Capacitor hands to the system browser.
    async openExternal(url) {
      window.open(url, '_blank');
    },

    // Rule 6: the app's page in system Settings (local AppSettings plugin).
    async openAppSettings() {
      try {
        await AppSettings.open();
      } catch {
        // Nothing useful to show: the row simply does nothing.
      }
    },

    // Rule 8: status bar and splash. `style` is the app's resolved theme: a light theme needs dark
    // status-bar text (Style.Light), a dark theme light text (Style.Dark).
    setStatusBarStyle(style) {
      try {
        ignore(StatusBar.setStyle({ style: style === 'light' ? Style.Light : Style.Dark }));
      } catch {
        // Cosmetic only.
      }
    },
    hideSplash() {
      try {
        ignore(SplashScreen.hide());
      } catch {
        // The splash also hides itself if the bridge reloads.
      }
    },
  };
  return service;
}
