// SPDX-License-Identifier: GPL-3.0-only
// PlatformService contract: docs/architecture.md section 10.8.

export type Platform = 'ios' | 'android' | 'web';

export interface PlatformCapabilities {
  systemNotifications: boolean;
  snapshotFiles: boolean;
  tips: boolean;
  donationLink: boolean;
  openAppSettings: boolean;
  haptics: boolean;
  shareFiles: boolean;
}

export type ShareResult = 'shared' | 'saved' | 'cancelled' | 'failed';
/** `printed`: the system print dialog was opened (web). Native shares the document instead. */
export type PrintResult = 'printed' | ShareResult;
export type HapticKind = 'selection' | 'success' | 'warning';
/** docs/design/shopping-list.md SL 10: text through the share sheet, or copied where there is none. */
export type ShareTextResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface PlatformService {
  readonly platform: Platform;
  /** "1.0.0" */
  readonly appVersion: string;
  /** "1" */
  readonly buildNumber: string;
  readonly capabilities: PlatformCapabilities;
  // connectivity
  isOnline(): boolean;
  onOnlineChange(cb: (online: boolean) => void): () => void;
  // lifecycle
  onResume(cb: () => void): () => void;
  onPause(cb: () => void): () => void;
  /** Android; return true from the callback when the press was handled. */
  onBackButton(cb: () => boolean): () => void;
  // feedback
  haptic(kind: HapticKind): void;
  // leaving the app
  shareFile(fileName: string, data: string | Blob, mimeType: string): Promise<ShareResult>;
  /**
   * A print-styled HTML document (the CJK inventory sheet, architecture 10.6 and 14.1). Web: the
   * system print dialog (`window.print()`), where "Save as PDF" gives a file. Native: the document is
   * shared as an `.html` file through `shareFile` (WebViews do not implement `window.print()`; a
   * print plugin would be needed for a direct print dialog).
   */
  printHtml(html: string, fileName: string): Promise<PrintResult>;
  /**
   * Plain text through the system share sheet (shopping-list.md SL 10): native `Share.share({ text })`;
   * web `navigator.share({ text })` when available, else the clipboard (`'copied'`). The app sends
   * nothing itself.
   */
  shareText(text: string, title?: string): Promise<ShareTextResult>;
  /** Puts text on the clipboard ("Copy"). `false` when the clipboard is not available. */
  copyText(text: string): Promise<boolean>;
  /**
   * Keeps the screen on while `on` (shopping-list.md SL 7, "in the shop"): the Screen Wake Lock API on
   * the web, `isIdleTimerDisabled` on iOS and `FLAG_KEEP_SCREEN_ON` on Android through the app's own
   * `KeepAwake` plugin. Resolves `true` only when the screen is now held on; `false` where it is not
   * available. `keepAwake(false)` always releases.
   */
  keepAwake(on: boolean): Promise<boolean>;
  /**
   * Empties the share cache (native: `Directory.Cache/share/`, the last exported backup or PDF).
   * Delete all data; rejects when something is left. Nothing to do on the web.
   */
  clearShareCache(): Promise<void>;
  openExternal(url: string): Promise<void>;
  openAppSettings(): Promise<void>;
  // chrome
  setStatusBarStyle(style: 'light' | 'dark'): void;
  hideSplash(): void;
}
