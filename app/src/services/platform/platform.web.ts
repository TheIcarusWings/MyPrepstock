// SPDX-License-Identifier: GPL-3.0-only
// Web (PWA) implementation of PlatformService: docs/architecture.md section 10.8.
import type {
  Platform,
  PlatformCapabilities,
  PlatformService,
  PrintResult,
  ShareResult,
  ShareTextResult,
} from './types';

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

/** While printing, only the sheet is shown: Ionic's full-height, clipped layout is undone. */
const PRINT_HOST_CSS = `
@media screen { .mp-print-host { display: none !important; } }
@media print {
  html.mp-printing, html.mp-printing body {
    height: auto !important; overflow: visible !important; position: static !important;
    background: #fff !important;
  }
  html.mp-printing body > :not(.mp-print-host) { display: none !important; }
  html.mp-printing .mp-print-host { display: block !important; }
}`;

/**
 * Prints an HTML document in this page: its body and styles are copied into a host element that only
 * the print media shows, then the system print dialog opens. Removed after printing (or replaced by
 * the next print). No iframe, so it behaves the same in every browser and passes the page's CSP.
 */
function printInPage(html: string): PrintResult {
  try {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.querySelectorAll('.mp-print-host, style[data-mp-print]').forEach((n) => n.remove());
    const style = document.createElement('style');
    style.dataset['mpPrint'] = '';
    style.textContent = [
      ...Array.from(parsed.querySelectorAll('style'), (s) => s.textContent ?? ''),
      PRINT_HOST_CSS,
    ].join('\n');
    const host = document.createElement('div');
    host.className = 'mp-print-host';
    host.lang = parsed.documentElement.lang;
    host.dataset['testid'] = 'print-host';
    for (const node of Array.from(parsed.body.childNodes))
      host.append(document.importNode(node, true));
    document.head.append(style);
    document.body.append(host);
    document.documentElement.classList.add('mp-printing');
    const cleanup = () => {
      host.remove();
      style.remove();
      document.documentElement.classList.remove('mp-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    return 'printed';
  } catch {
    return 'failed';
  }
}

/** "Copy": the async clipboard where the page may use it, else a hidden text area and `copy`. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission refused or not focused: try the old way.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** shopping-list.md SL 10 on the web: the share sheet when the browser has one, else the clipboard. */
async function shareTextWeb(text: string, title?: string): Promise<ShareTextResult> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(title ? { text, title } : { text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Not allowed here (no user gesture, an insecure page): copy instead.
    }
  }
  return (await copyToClipboard(text)) ? 'copied' : 'failed';
}

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}
interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

/**
 * The Screen Wake Lock API (shopping-list.md SL 7), feature-detected. The browser drops the lock when
 * the page is hidden; the screen asks again on resume. Where it is missing, nothing happens.
 */
export function createWakeLock(nav: { wakeLock?: WakeLockLike } | undefined = globalThis.navigator as never) {
  let sentinel: WakeLockSentinelLike | null = null;
  return async (on: boolean): Promise<boolean> => {
    if (!on) {
      const held = sentinel;
      sentinel = null;
      if (held && !held.released) await held.release().catch(() => undefined);
      return false;
    }
    if (!nav?.wakeLock || typeof nav.wakeLock.request !== 'function') return false;
    if (sentinel && !sentinel.released) return true;
    try {
      sentinel = await nav.wakeLock.request('screen');
      return true;
    } catch {
      sentinel = null;
      return false;
    }
  };
}

/**
 * The web implementation. `platform` and `capabilities` are parameters so tests and tools can
 * build a web-backed service that reports another target.
 */
export function createWebPlatform(
  platform: Platform = 'web',
  capabilities: PlatformCapabilities = WEB_CAPABILITIES,
): PlatformService {
  const wakeLock = createWakeLock();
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
    async clearShareCache() {
      // The web shares or downloads from memory: there is no cache to empty.
    },
    async printHtml(html) {
      return printInPage(html);
    },
    shareText: shareTextWeb,
    copyText: copyToClipboard,
    keepAwake: (on) => wakeLock(on),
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
