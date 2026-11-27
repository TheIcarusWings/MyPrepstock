// SPDX-License-Identifier: GPL-3.0-only
// Test-only query flags (docs/architecture.md 3.2 rule 4). Read only in development builds or when
// the build sets VITE_TEST_FLAGS=1; a production build ignores the query string completely.
import { isLanguageCode, type Language } from './domain/languages';
import type { Platform } from './services/platform/types';
import { isAppMode, type AppMode } from './ui/theme/mode';

export interface DevFlags {
  /** `?mode=ios|md` forces the Ionic mode. */
  mode: AppMode | undefined;
  /** `?fake=platform,scanner,off` selects fake service implementations. */
  fake: ReadonlySet<string>;
  /**
   * `?seed=sample` loads the canvas sample household (Appendix A) at start-up (src/devSeed.ts);
   * `?seed=bag` the go-bag fixture (docs/design/go-bag.md Appendix B); `?seed=store` the same
   * household named in the `?lang=` language, for the store screenshots.
   */
  seed: 'sample' | 'bag' | 'store' | undefined;
  /** `?platform=ios|android|web` with `?fake=platform`: the fake platform reports that target. */
  platform: Platform | undefined;
  /** `?pseudo=1` shows every string in the en-XA pseudo-locale (i18n/pseudo.ts). */
  pseudo: boolean;
  /** `?lang=de` sets the app language at start-up (layout checks in a placeholder locale). */
  lang: Language | undefined;
}

export function parseDevFlags(search: string, enabled: boolean): DevFlags {
  if (!enabled)
    return {
      mode: undefined,
      fake: new Set(),
      seed: undefined,
      platform: undefined,
      pseudo: false,
      lang: undefined,
    };
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  const fake = (params.get('fake') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const seedParam = params.get('seed');
  const seed =
    seedParam === 'sample' || seedParam === 'bag' || seedParam === 'store' ? seedParam : undefined;
  const platform = params.get('platform');
  const lang = params.get('lang');
  return {
    mode: isAppMode(mode) ? mode : undefined,
    fake: new Set(fake),
    seed,
    platform:
      platform === 'ios' || platform === 'android' || platform === 'web' ? platform : undefined,
    pseudo: params.get('pseudo') === '1',
    lang: isLanguageCode(lang) ? lang : undefined,
  };
}

export function flagsEnabled(): boolean {
  return import.meta.env.DEV || import.meta.env['VITE_TEST_FLAGS'] === '1';
}
