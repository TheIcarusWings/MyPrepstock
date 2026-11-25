// SPDX-License-Identifier: GPL-3.0-only
import { useSyncExternalStore } from 'react';
import { getResolvedTheme, subscribeTheme, type ResolvedTheme } from '../theme/appearance';

/** The theme in effect (`light` or `dark`), after resolving Appearance = System. */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeTheme, getResolvedTheme, () => 'light');
}
