// SPDX-License-Identifier: GPL-3.0-only
// Web (PWA) implementation of PlatformService: docs/architecture.md section 10.8.
import type { Platform, PlatformCapabilities, PlatformService, ShareResult } from './types';

declare const __APP_VERSION__: string;

export const WEB_CAPABILITIES: PlatformCapabilities = {
  systemNotifications: false,
  snapshotFiles: false,
  tips: false,
  // §10.7 rule 6: the PWA has no donation or support row at all.
  donationLink: false,
  openAppSettings: false,
  haptics: false,
  shareFiles: false,
};

function appVersion(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
}

function canShareFiles(file: File): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

async function shareOrDownload(
  fileName: string,
  data: string | Blob,
  mimeType: string,
): Promise<ShareResult> {
  const blob = typeof data === 'string' ? new Blob([data], { type: mimeType }) : data;
  try {
    const file = new File([blob], fileName, { type: mimeType });
    if (canShareFiles(file)) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
        // Fall through to the download link.
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/**
 * The web implementation. `platform` and `capabilities` are parameters so tests and tools can
 * build a web-backed service that reports another target.
 */
export function createWebPlatform(
  platform: Platform = 'web',
  capabilities: PlatformCapabilities = WEB_CAPABILITIES,
): PlatformService {
  return {
    platform,
    appVersion: appVersion(),
    buildNumber: '1',
    capabilities: {
      ...capabilities,
      shareFiles: capabilities.shareFiles || typeof navigator.canShare === 'function',
    },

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

    onResume(cb) {
      const handler = () => {
        if (document.visibilityState === 'visible') cb();
      };
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    },
    onPause(cb) {
      const handler = () => {
        if (document.visibilityState === 'hidden') cb();
      };
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    },
    onBackButton() {
      // No hardware back button on the web.
      return () => undefined;
    },

    haptic() {
      // No-op on the web.
    },

    shareFile: shareOrDownload,
    async openExternal(url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    async openAppSettings() {
      // Native only.
    },

    setStatusBarStyle() {
      // The `theme-color` meta tag is handled by ui/theme/appearance.ts.
    },
    hideSplash() {
      // No splash on the web.
    },
  };
}
