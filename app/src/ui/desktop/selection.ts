// SPDX-License-Identifier: GPL-3.0-only
// Master–detail URL state (docs/design/desktop-web.md §5): every selection is a URL, so Back,
// Forward, reload and shared links work. Pure helpers, unit-tested.

/** The selected id under `base` (`/tabs/inventory/p_x` → `p_x`), or null for the bare list. */
export function selectedId(pathname: string, base: string): string | null {
  if (!pathname.startsWith(`${base}/`)) return null;
  const rest = pathname.slice(base.length + 1).split('/')[0] ?? '';
  if (!rest) return null;
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

export function selectionPath(base: string, id: string | null): string {
  return id === null ? base : `${base}/${encodeURIComponent(id)}`;
}

export type HistoryOp = 'push' | 'replace';

/**
 * §5.2 rule 2: a click (pane closed or open) pushes; moving the selection with the keyboard
 * replaces, so holding an arrow key does not fill the history.
 */
export function selectOp(via: 'pointer' | 'keyboard'): HistoryOp {
  return via === 'keyboard' ? 'replace' : 'push';
}

/** History state marking an entry pushed from the bare list (so Close can go back to it). */
export interface SelectionState {
  mpFromList?: boolean;
}

/**
 * §5.2 rule 2: Close and Esc go to the bare list: back when the entry before is that list (the
 * selection was pushed from it), else a push.
 */
export function closeOp(state: unknown): 'back' | 'push' {
  return (state as SelectionState | null | undefined)?.mpFromList ? 'back' : 'push';
}

/** The id `delta` rows away from `current` in `ids` (clamped); the first row when none is selected. */
export function moveSelection(ids: readonly string[], current: string | null, delta: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const index = current === null ? -1 : ids.indexOf(current);
  if (index === -1) return delta === 1 ? (ids[0] ?? null) : (ids[ids.length - 1] ?? null);
  const next = Math.min(Math.max(index + delta, 0), ids.length - 1);
  return ids[next] ?? null;
}
