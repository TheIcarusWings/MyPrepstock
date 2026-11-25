// SPDX-License-Identifier: GPL-3.0-only
// Appearance: System / Light / Dark (docs/architecture.md 12.2).
// `system` puts no class on <html>; `light` adds `theme-light`; `dark` adds `theme-dark`.
// The choice is mirrored in localStorage so it can be read synchronously before first paint
// (public/theme-init.js does that); the database stays the source of truth (section 11.4).
import type { Appearance } from '../../domain/types';

export const APPEARANCE_KEY = 'mp.appearance';
export type ResolvedTheme = 'light' | 'dark';

const FALLBACK_BG: Record<ResolvedTheme, string> = { light: '#EEF1EF', dark: '#0E1412' };

export function isAppearance(value: unknown): value is Appearance {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function readStoredAppearance(): Appearance {
  try {
    const value = window.localStorage.getItem(APPEARANCE_KEY);
    return isAppearance(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function storeAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(APPEARANCE_KEY, appearance);
  } catch {
    /* storage blocked: the database still holds the setting */
  }
}

export function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function resolveTheme(appearance: Appearance, systemDark: boolean): ResolvedTheme {
  if (appearance === 'dark') return 'dark';
  if (appearance === 'light') return 'light';
  return systemDark ? 'dark' : 'light';
}

let currentAppearance: Appearance = 'system';
const listeners = new Set<() => void>();

export function getAppearance(): Appearance {
  return currentAppearance;
}

export function getResolvedTheme(): ResolvedTheme {
  return resolveTheme(currentAppearance, systemPrefersDark());
}

/** For `useSyncExternalStore`: called when the appearance or the system scheme changes. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface AppearanceOptions {
  /** Called with the resolved theme, e.g. to set the native status bar style. */
  onTheme?: (theme: ResolvedTheme) => void;
}

/** Sets the theme class, `color-scheme` and the `theme-color` meta tag; notifies subscribers. */
export function applyAppearance(appearance: Appearance, options: AppearanceOptions = {}): void {
  currentAppearance = appearance;
  const root = document.documentElement;
  root.classList.remove('theme-light', 'theme-dark');
  if (appearance === 'light') root.classList.add('theme-light');
  if (appearance === 'dark') root.classList.add('theme-dark');
  root.style.colorScheme = appearance === 'system' ? 'light dark' : appearance;

  const theme = getResolvedTheme();
  const tokenBg = getComputedStyle(root).getPropertyValue('--mp-bg').trim();
  const bg = tokenBg || FALLBACK_BG[theme];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  // Kept in step with public/theme-init.js, which sets it before the stylesheet loads.
  root.style.backgroundColor = bg;
  options.onTheme?.(theme);
  listeners.forEach((listener) => listener());
}

/**
 * Applies the stored appearance and re-applies it when the system colour scheme changes.
 * Returns a function that stops listening.
 */
export function initAppearance(options: AppearanceOptions = {}): () => void {
  applyAppearance(readStoredAppearance(), options);
  let query: MediaQueryList | null = null;
  try {
    query = window.matchMedia('(prefers-color-scheme: dark)');
  } catch {
    query = null;
  }
  const onChange = () => applyAppearance(currentAppearance, options);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** Changes the appearance now and remembers it for the next first paint. */
export function setAppearance(appearance: Appearance, options: AppearanceOptions = {}): void {
  storeAppearance(appearance);
  applyAppearance(appearance, options);
}
