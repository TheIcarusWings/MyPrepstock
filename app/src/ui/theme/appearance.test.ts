// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_KEY,
  applyAppearance,
  getResolvedTheme,
  readStoredAppearance,
  resolveTheme,
  setAppearance,
  subscribeTheme,
} from './appearance';
import { getAppMode, resolveMode, setAppMode } from './mode';

function mockSystemDark(dark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: dark && query.includes('dark'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  window.matchMedia = globalThis.matchMedia;
}

const root = document.documentElement;

beforeEach(() => {
  root.className = '';
  root.removeAttribute('style');
  window.localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#EEF1EF">';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('appearance', () => {
  it('resolves System from the OS scheme, and Light/Dark as chosen', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('System puts no class on <html>; Light and Dark add theme-light / theme-dark', () => {
    applyAppearance('system');
    expect(root.classList.contains('theme-light')).toBe(false);
    expect(root.classList.contains('theme-dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light dark');

    applyAppearance('dark');
    expect(root.classList.contains('theme-dark')).toBe(true);
    expect(root.classList.contains('theme-light')).toBe(false);
    expect(root.style.colorScheme).toBe('dark');

    applyAppearance('light');
    expect(root.classList.contains('theme-light')).toBe(true);
    expect(root.classList.contains('theme-dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');

    applyAppearance('system');
    expect(root.classList.contains('theme-light')).toBe(false);
  });

  it('setAppearance stores the mirror for the next first paint and notifies subscribers', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);
    setAppearance('dark');
    expect(window.localStorage.getItem(APPEARANCE_KEY)).toBe('dark');
    expect(readStoredAppearance()).toBe('dark');
    expect(getResolvedTheme()).toBe('dark');
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  it('reads System when nothing or garbage is stored', () => {
    expect(readStoredAppearance()).toBe('system');
    window.localStorage.setItem(APPEARANCE_KEY, 'purple');
    expect(readStoredAppearance()).toBe('system');
  });

  it('reports the resolved theme for System from matchMedia', () => {
    mockSystemDark(true);
    applyAppearance('system');
    expect(getResolvedTheme()).toBe('dark');
  });

  it('calls the status bar hook with the resolved theme', () => {
    const onTheme = vi.fn();
    applyAppearance('dark', { onTheme });
    expect(onTheme).toHaveBeenCalledWith('dark');
  });
});

describe('public/theme-init.js (runs before first paint)', () => {
  const script = readFileSync(join(import.meta.dirname, '../../../public/theme-init.js'), 'utf-8');
  const run = () => new Function(script)();

  it('applies a stored Dark / Light choice synchronously', () => {
    window.localStorage.setItem(APPEARANCE_KEY, 'dark');
    run();
    expect(root.classList.contains('theme-dark')).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#0E1412',
    );

    root.className = '';
    window.localStorage.setItem(APPEARANCE_KEY, 'light');
    run();
    expect(root.classList.contains('theme-light')).toBe(true);
  });

  it('leaves System without a class and follows the OS for theme-color', () => {
    mockSystemDark(true);
    run();
    expect(root.className).toBe('');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#0E1412',
    );
  });

  it('sets <html lang> from the stored language', () => {
    window.localStorage.setItem('mp.language', 'pt-PT');
    run();
    expect(root.getAttribute('lang')).toBe('pt-PT');
  });

  it('agrees with appearance.ts on the storage key', () => {
    expect(script).toContain(`'${APPEARANCE_KEY}'`);
  });
});

describe('mode', () => {
  it('resolves the Ionic mode: a forced value wins, else iOS or md', () => {
    expect(resolveMode(undefined, true)).toBe('ios');
    expect(resolveMode(undefined, false)).toBe('md');
    expect(resolveMode('md', true)).toBe('md');
    expect(resolveMode('ios', false)).toBe('ios');
  });

  it('puts the mode class on <html> and exposes it', () => {
    setAppMode('ios');
    expect(root.classList.contains('ios')).toBe(true);
    expect(getAppMode()).toBe('ios');
    setAppMode('md');
    expect(root.classList.contains('ios')).toBe(false);
    expect(root.classList.contains('md')).toBe(true);
  });
});
