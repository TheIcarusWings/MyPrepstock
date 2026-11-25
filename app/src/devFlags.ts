// SPDX-License-Identifier: GPL-3.0-only
// Test-only query flags (docs/architecture.md 3.2 rule 4). Read only in development builds or when
// the build sets VITE_TEST_FLAGS=1; a production build ignores the query string completely.
import { isAppMode, type AppMode } from './ui/theme/mode';

export interface DevFlags {
  /** `?mode=ios|md` forces the Ionic mode. */
  mode: AppMode | undefined;
  /** `?fake=platform,scanner,off` selects fake service implementations. */
  fake: ReadonlySet<string>;
}

export function parseDevFlags(search: string, enabled: boolean): DevFlags {
  if (!enabled) return { mode: undefined, fake: new Set() };
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  const fake = (params.get('fake') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return { mode: isAppMode(mode) ? mode : undefined, fake: new Set(fake) };
}

export function flagsEnabled(): boolean {
  return import.meta.env.DEV || import.meta.env['VITE_TEST_FLAGS'] === '1';
}
