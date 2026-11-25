// SPDX-License-Identifier: GPL-3.0-only
// Status bar style (docs/architecture.md 10.8 rule 8, 12.2, 19 T20). The style follows the resolved
// theme (light theme: dark text; dark theme: light text), except on the Scan screen, whose
// viewfinder is dark in both themes: there the bar always has light text, and on the web the
// `theme-color` meta tag takes the viewfinder colour. One place decides, so a theme change while
// Scan is open does not turn the bar back.
import type { PlatformService } from '../../services/platform/types';
import { getResolvedTheme, subscribeTheme, type ResolvedTheme } from './appearance';

/** The Scan screen's background (ScanPage.css `--scan-bg`). */
export const SCAN_BAR_COLOR = '#0c1210';

type StatusBarTarget = Pick<PlatformService, 'setStatusBarStyle'>;

let target: StatusBarTarget | null = null;
let scanOpen = false;
let themeColorBeforeScan: string | null = null;

/** The style the bar should have now. */
export function statusBarStyle(theme: ResolvedTheme = getResolvedTheme()): ResolvedTheme {
  return scanOpen ? 'dark' : theme;
}

function apply(): void {
  target?.setStatusBarStyle(statusBarStyle());
}

/** main.tsx: sets the style now and follows theme changes. Returns a stop function. */
export function initStatusBar(platform: StatusBarTarget): () => void {
  target = platform;
  apply();
  const stop = subscribeTheme(() => {
    // applyAppearance has just written the theme's colour into the meta tag; Scan keeps its own.
    if (scanOpen) {
      themeColorBeforeScan = themeColorMeta()?.getAttribute('content') ?? null;
      themeColorMeta()?.setAttribute('content', SCAN_BAR_COLOR);
    }
    apply();
  });
  return () => {
    stop();
    target = null;
  };
}

function themeColorMeta(): HTMLMetaElement | null {
  return typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
}

/** AppShell: the Scan screen is shown (true) or left (false). */
export function setScanStatusBar(open: boolean): void {
  if (open === scanOpen) return;
  scanOpen = open;
  const meta = themeColorMeta();
  if (open) {
    themeColorBeforeScan = meta?.getAttribute('content') ?? null;
    meta?.setAttribute('content', SCAN_BAR_COLOR);
  } else if (themeColorBeforeScan !== null) {
    meta?.setAttribute('content', themeColorBeforeScan);
    themeColorBeforeScan = null;
  }
  apply();
}
