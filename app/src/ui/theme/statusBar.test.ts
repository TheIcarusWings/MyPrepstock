// SPDX-License-Identifier: GPL-3.0-only
// Status bar per theme, and always light text on the dark Scan viewfinder (§10.8 rule 8, §12.2, T20).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFakePlatform } from '../../services/platform/platform.fake';
import { applyAppearance } from './appearance';
import { initStatusBar, SCAN_BAR_COLOR, setScanStatusBar } from './statusBar';

let stop: () => void = () => undefined;
const meta = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

beforeEach(() => {
  const tag = document.createElement('meta');
  tag.name = 'theme-color';
  tag.content = '#EEF1EF';
  document.head.append(tag);
});

afterEach(() => {
  setScanStatusBar(false);
  stop();
  applyAppearance('system');
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
});

describe('status bar style', () => {
  it('follows the theme: light theme → dark text ("light" style), dark theme → "dark"', () => {
    const platform = createFakePlatform({ platform: 'android' });
    applyAppearance('light');
    stop = initStatusBar(platform);
    expect(platform.calls.statusBar.at(-1)).toBe('light');
    applyAppearance('dark');
    expect(platform.calls.statusBar.at(-1)).toBe('dark');
  });

  it('is dark on Scan in the light theme, keeps it through a theme change, restores after', () => {
    const platform = createFakePlatform({ platform: 'ios' });
    applyAppearance('light');
    stop = initStatusBar(platform);
    const before = meta();
    setScanStatusBar(true);
    expect(platform.calls.statusBar.at(-1)).toBe('dark');
    expect(meta()).toBe(SCAN_BAR_COLOR);
    applyAppearance('light');
    expect(platform.calls.statusBar.at(-1)).toBe('dark');
    expect(meta()).toBe(SCAN_BAR_COLOR);
    setScanStatusBar(false);
    expect(platform.calls.statusBar.at(-1)).toBe('light');
    expect(meta()).toBe(before);
  });
});
