// SPDX-License-Identifier: GPL-3.0-only
// Per-browser desktop preferences (docs/design/desktop-web.md §4.6, §6.4; owner decision 9): the
// keyboard shortcuts switch (`mp.shortcuts`, default on), the webcam choice (`mp.desktopCamera`,
// default off) and the Inventory table sort (`mp.inventorySort`, default grouped by category).
// They live with the other per-device preferences in localStorage (as the appearance and language
// mirrors do): they are not household data, so they are never exported or synced.
import { useSyncExternalStore } from 'react';

export const SHORTCUTS_KEY = 'mp.shortcuts';
export const CAMERA_KEY = 'mp.desktopCamera';
export const SORT_KEY = 'mp.inventorySort';

const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
  memory.set(key, value);
  listeners.forEach((l) => l());
}

/** Values written while storage is blocked still apply for the session. */
const memory = new Map<string, string>();
const get = (key: string): string | null => memory.get(key) ?? read(key);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function shortcutsEnabled(): boolean {
  return get(SHORTCUTS_KEY) !== 'off';
}

export function setShortcutsEnabled(on: boolean): void {
  write(SHORTCUTS_KEY, on ? 'on' : 'off');
}

export function useShortcutsEnabled(): boolean {
  return useSyncExternalStore(subscribe, shortcutsEnabled, () => true);
}

export function cameraWanted(): boolean {
  return get(CAMERA_KEY) === 'on';
}

export function setCameraWanted(on: boolean): void {
  write(CAMERA_KEY, on ? 'on' : 'off');
}

export type SortColumn = 'category' | 'name' | 'quantity' | 'location' | 'expiry';
export interface TableSort {
  column: SortColumn;
  dir: 'asc' | 'desc';
}

/** Owner decision 9: grouped by category, like the phone. */
export const DEFAULT_SORT: TableSort = { column: 'category', dir: 'asc' };
const COLUMNS: readonly SortColumn[] = ['category', 'name', 'quantity', 'location', 'expiry'];

export function parseSort(value: string | null): TableSort {
  if (!value) return DEFAULT_SORT;
  const [column, dir] = value.split(':');
  if (!COLUMNS.includes(column as SortColumn) || (dir !== 'asc' && dir !== 'desc')) return DEFAULT_SORT;
  return { column: column as SortColumn, dir };
}

export function tableSort(): TableSort {
  return parseSort(get(SORT_KEY));
}

let sortSnapshot: { raw: string | null; value: TableSort } = { raw: null, value: DEFAULT_SORT };
function sortForStore(): TableSort {
  const raw = get(SORT_KEY);
  if (raw !== sortSnapshot.raw) sortSnapshot = { raw, value: parseSort(raw) };
  return sortSnapshot.value;
}

export function setTableSort(sort: TableSort): void {
  write(SORT_KEY, `${sort.column}:${sort.dir}`);
}

export function useTableSort(): TableSort {
  return useSyncExternalStore(subscribe, sortForStore, () => DEFAULT_SORT);
}
