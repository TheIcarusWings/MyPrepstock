// SPDX-License-Identifier: GPL-3.0-only
// Deterministic in-memory PlatformService for tests and for `?fake=platform` (section 3.2 rule 4).
import { WEB_CAPABILITIES } from './platform.web';
import type {
  HapticKind,
  Platform,
  PlatformCapabilities,
  PlatformService,
  ShareResult,
  ShareTextResult,
} from './types';

export interface FakePlatformOptions {
  platform?: Platform;
  online?: boolean;
  capabilities?: Partial<PlatformCapabilities>;
  shareResult?: ShareResult;
  /** What `shareText` answers (default `shared`). */
  shareTextResult?: ShareTextResult;
  /** Whether `keepAwake(true)` holds the screen (default `true`). */
  keepAwake?: boolean;
}

export interface FakePlatform extends PlatformService {
  setOnline(online: boolean): void;
  emitResume(): void;
  emitPause(): void;
  /** Simulates the Android back button; true when a handler consumed it. */
  pressBack(): boolean;
  readonly calls: {
    haptics: HapticKind[];
    shared: { fileName: string; mimeType: string }[];
    shareCacheCleared: number;
    printed: { fileName: string; html: string }[];
    opened: string[];
    statusBar: ('light' | 'dark')[];
    splashHidden: number;
    appSettingsOpened: number;
    sharedText: string[];
    copied: string[];
    /** Every keepAwake call, in order. */
    keepAwake: boolean[];
  };
  /** Whether the screen is held on now. */
  readonly awake: boolean;
}

export function createFakePlatform(options: FakePlatformOptions = {}): FakePlatform {
  let online = options.online ?? true;
  const onlineCbs = new Set<(online: boolean) => void>();
  const resumeCbs = new Set<() => void>();
  const pauseCbs = new Set<() => void>();
  const backCbs: (() => boolean)[] = [];
  const calls: FakePlatform['calls'] = {
    haptics: [],
    shared: [],
    shareCacheCleared: 0,
    printed: [],
    opened: [],
    statusBar: [],
    splashHidden: 0,
    appSettingsOpened: 0,
    sharedText: [],
    copied: [],
    keepAwake: [],
  };
  let awake = false;
  const subscribe = <T>(set: Set<T>, cb: T) => {
    set.add(cb);
    return () => {
      set.delete(cb);
    };
  };

  return {
    platform: options.platform ?? 'web',
    appVersion: '1.0.0',
    buildNumber: '1',
    capabilities: { ...WEB_CAPABILITIES, ...options.capabilities },
    isOnline: () => online,
    onOnlineChange: (cb) => subscribe(onlineCbs, cb),
    onResume: (cb) => subscribe(resumeCbs, cb),
    onPause: (cb) => subscribe(pauseCbs, cb),
    onBackButton(cb) {
      backCbs.push(cb);
      return () => {
        const i = backCbs.indexOf(cb);
        if (i >= 0) backCbs.splice(i, 1);
      };
    },
    haptic: (kind) => {
      calls.haptics.push(kind);
    },
    async shareFile(fileName, _data, mimeType) {
      calls.shared.push({ fileName, mimeType });
      return options.shareResult ?? 'shared';
    },
    async printHtml(html, fileName) {
      calls.printed.push({ fileName, html });
      return 'printed';
    },
    async clearShareCache() {
      calls.shareCacheCleared += 1;
    },
    async shareText(text) {
      calls.sharedText.push(text);
      return options.shareTextResult ?? 'shared';
    },
    async copyText(text) {
      calls.copied.push(text);
      return true;
    },
    async keepAwake(on) {
      calls.keepAwake.push(on);
      awake = on && (options.keepAwake ?? true);
      return awake;
    },
    get awake() {
      return awake;
    },
    async openExternal(url) {
      calls.opened.push(url);
    },
    async openAppSettings() {
      calls.appSettingsOpened += 1;
    },
    setStatusBarStyle: (style) => {
      calls.statusBar.push(style);
    },
    hideSplash: () => {
      calls.splashHidden += 1;
    },
    setOnline(next) {
      online = next;
      onlineCbs.forEach((cb) => cb(next));
    },
    emitResume: () => resumeCbs.forEach((cb) => cb()),
    emitPause: () => pauseCbs.forEach((cb) => cb()),
    pressBack() {
      // The most recently registered handler gets the press first.
      for (let i = backCbs.length - 1; i >= 0; i--) {
        if (backCbs[i]?.()) return true;
      }
      return false;
    },
    calls,
  };
}
