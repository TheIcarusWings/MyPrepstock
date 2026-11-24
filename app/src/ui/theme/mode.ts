// SPDX-License-Identifier: GPL-3.0-only
// Ionic mode: `ios` on iPhone/iPad, `md` elsewhere (docs/architecture.md 12.3). The mode is never
// overridden per component. The only override is the test/dev flag `?mode=ios|md` (src/devFlags.ts),
// which exists so both navigation structures can be rendered and screenshotted on any machine.

export type AppMode = 'ios' | 'md';

let current: AppMode = 'md';

export function isAppMode(value: unknown): value is AppMode {
  return value === 'ios' || value === 'md';
}

/** Resolves the mode once at start-up. `forced` comes from the dev flag; `isIos` from Ionic. */
export function resolveMode(forced: AppMode | undefined, isIos: boolean): AppMode {
  if (forced) return forced;
  return isIos ? 'ios' : 'md';
}

export function setAppMode(mode: AppMode): void {
  current = mode;
  const root = document.documentElement;
  root.classList.remove('ios', 'md');
  root.classList.add(mode);
}

/** The structure switch of section 3.2 rule 5: iOS mode gets a tab bar, md gets bar + FAB. */
export function getAppMode(): AppMode {
  return current;
}
