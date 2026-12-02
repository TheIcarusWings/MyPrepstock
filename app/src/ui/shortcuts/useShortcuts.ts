// SPDX-License-Identifier: GPL-3.0-only
// The one `keydown` listener of the desktop layout (docs/design/desktop-web.md §6). Global actions
// (N, /, 1–4, ?) are handled here; list and item actions go to the handler the visible page
// registered with `usePageKeys`, keyed by its tab path (Ionic keeps the other tabs mounted).
import { useEffect, useRef } from 'react';
import { dialogOpenIn, isUndoChord, shortcutAllowed } from './guard';
import { actionForKey, type ShortcutAction } from './registry';

/** What a page does with the list and item shortcuts. Each returns true when it acted. */
export interface PageKeys {
  move?(delta: 1 | -1, target: EventTarget | null): boolean;
  open?(target: EventTarget | null): boolean;
  use?(): boolean;
  replaced?(): boolean;
  edit?(): boolean;
  /** The shopping list: A adds an item, P prints (docs/design/shopping-list.md SL 4). */
  add?(): boolean;
  print?(): boolean;
  /** Close the pane, else clear the search. */
  escape?(): boolean;
}

const pages = new Map<string, PageKeys>();

/** The handler of the page whose path prefix matches `pathname` best. */
export function pageKeysFor(pathname: string): PageKeys | null {
  let best: { prefix: string; keys: PageKeys } | null = null;
  for (const [prefix, keys] of pages) {
    if ((pathname === prefix || pathname.startsWith(`${prefix}/`)) && (!best || prefix.length > best.prefix.length))
      best = { prefix, keys };
  }
  return best?.keys ?? null;
}

/** Registers the list and item shortcuts of a page for as long as it is mounted. */
export function usePageKeys(prefix: string, keys: PageKeys): void {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const proxy: PageKeys = {
      move: (d, t) => latest.current.move?.(d, t) ?? false,
      open: (t) => latest.current.open?.(t) ?? false,
      use: () => latest.current.use?.() ?? false,
      replaced: () => latest.current.replaced?.() ?? false,
      edit: () => latest.current.edit?.() ?? false,
      add: () => latest.current.add?.() ?? false,
      print: () => latest.current.print?.() ?? false,
      escape: () => latest.current.escape?.() ?? false,
    };
    pages.set(prefix, proxy);
    return () => {
      if (pages.get(prefix) === proxy) pages.delete(prefix);
    };
  }, [prefix]);
}

export interface GlobalActions {
  enabled: boolean;
  pathname: () => string;
  /** The shortcuts dialog is open: only Esc and ? act. */
  helpOpen: () => boolean;
  run(
    action: Exclude<ShortcutAction, 'down' | 'up' | 'open' | 'use' | 'replaced' | 'edit' | 'escape' | 'pageAdd' | 'pagePrint'>,
  ): void;
  closeHelp(): void;
}

/** Keys that also work while the focused element is a text field. */
const NEEDS_DEFAULT_PREVENTED = new Set<ShortcutAction>(['search', 'help']);

export function handleKey(event: KeyboardEvent, actions: GlobalActions, doc: Document = document): boolean {
  if (event.defaultPrevented) return false;
  // Ctrl/⌘ + Z: Undo while the Undo toast shows.
  if (actions.enabled && isUndoChord(event)) {
    const undo = Array.from(doc.querySelectorAll<HTMLButtonElement>('.mp-toast__action')).find(
      (b) => b.offsetParent !== null,
    );
    if (undo) {
      undo.click();
      return true;
    }
    return false;
  }
  const action = actionForKey(event.key);
  if (!action) return false;
  const helpOpen = actions.helpOpen();
  if (helpOpen) {
    if (action === 'escape' || action === 'help') {
      actions.closeHelp();
      return true;
    }
    return false;
  }
  if (action === 'escape') {
    // Dialogs and popovers close themselves on Esc; a field keeps its own Esc (clearing a search).
    if (!actions.enabled || dialogOpenIn(doc)) return false;
    return pageKeysFor(actions.pathname())?.escape?.() ?? false;
  }
  const allowed = shortcutAllowed(event, { enabled: actions.enabled, dialogOpen: dialogOpenIn(doc) });
  if (!allowed) return false;
  const page = pageKeysFor(actions.pathname());
  switch (action) {
    case 'down':
      return page?.move?.(1, event.target) ?? false;
    case 'up':
      return page?.move?.(-1, event.target) ?? false;
    case 'open':
      return page?.open?.(event.target) ?? false;
    case 'use':
      return page?.use?.() ?? false;
    case 'replaced':
      return page?.replaced?.() ?? false;
    case 'edit':
      return page?.edit?.() ?? false;
    case 'pageAdd':
      return page?.add?.() ?? false;
    case 'pagePrint':
      return page?.print?.() ?? false;
    default:
      if (NEEDS_DEFAULT_PREVENTED.has(action)) event.preventDefault();
      actions.run(action);
      return true;
  }
}

/** Installs the listener while mounted. `actions` may change between renders. */
export function useShortcuts(actions: GlobalActions): void {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (handleKey(event, latest.current)) event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
