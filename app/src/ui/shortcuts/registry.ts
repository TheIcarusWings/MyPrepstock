// SPDX-License-Identifier: GPL-3.0-only
// The keyboard shortcuts of the desktop layout (docs/design/desktop-web.md §6). One list feeds both
// the key handler (useShortcuts) and the help dialog, so the dialog cannot drift from the behaviour.
// Key caps are not translated (§9 rule 4); the descriptions are `desktop:shortcuts.*` strings.

export type ShortcutAction =
  | 'add'
  | 'search'
  | 'dashboard'
  | 'inventory'
  | 'expiring'
  | 'shopping'
  | 'settings'
  | 'help'
  | 'escape'
  | 'down'
  | 'up'
  | 'open'
  | 'use'
  | 'replaced'
  | 'edit'
  | 'pageAdd'
  | 'pagePrint';

export type ShortcutGroup = 'anywhere' | 'inList' | 'onItem';

export interface Shortcut {
  /** Matched against `event.key`, case-insensitive (layout-aware, §6 rule 1). */
  keys: readonly string[];
  action: ShortcutAction;
  group: ShortcutGroup;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { keys: ['n'], action: 'add', group: 'anywhere' },
  { keys: ['/'], action: 'search', group: 'anywhere' },
  { keys: ['1'], action: 'dashboard', group: 'anywhere' },
  { keys: ['2'], action: 'inventory', group: 'anywhere' },
  { keys: ['3'], action: 'expiring', group: 'anywhere' },
  { keys: ['4'], action: 'shopping', group: 'anywhere' },
  { keys: ['5'], action: 'settings', group: 'anywhere' },
  { keys: ['?'], action: 'help', group: 'anywhere' },
  { keys: ['Escape'], action: 'escape', group: 'anywhere' },
  { keys: ['j', 'ArrowDown'], action: 'down', group: 'inList' },
  { keys: ['k', 'ArrowUp'], action: 'up', group: 'inList' },
  { keys: ['Enter'], action: 'open', group: 'inList' },
  { keys: ['u'], action: 'use', group: 'onItem' },
  { keys: ['r'], action: 'replaced', group: 'onItem' },
  { keys: ['e'], action: 'edit', group: 'onItem' },
  // The shopping list page (docs/design/shopping-list.md SL 4): A adds an item, P prints.
  { keys: ['a'], action: 'pageAdd', group: 'inList' },
  { keys: ['p'], action: 'pagePrint', group: 'inList' },
];

const BY_KEY = new Map<string, ShortcutAction>();
for (const s of SHORTCUTS) for (const k of s.keys) BY_KEY.set(k.length === 1 ? k.toLowerCase() : k, s.action);

/** The action of a key, or null. Letters match in either case; `?` and `/` as typed. */
export function actionForKey(key: string): ShortcutAction | null {
  return BY_KEY.get(key.length === 1 ? key.toLowerCase() : key) ?? null;
}

/** The rows of the help dialog: description key and the caps to draw (§6, artboard 46). */
export interface HelpRow {
  labelKey:
    | 'shortcuts.add'
    | 'shortcuts.search'
    | 'shortcuts.sections'
    | 'shortcuts.help'
    | 'shortcuts.escape'
    | 'shortcuts.move'
    | 'shortcuts.moveArrows'
    | 'shortcuts.open'
    | 'shortcuts.use'
    | 'shortcuts.replaced'
    | 'shortcuts.edit'
    | 'shortcuts.undo'
    | 'shortcuts.shoppingAdd'
    | 'shortcuts.shoppingPrint';
  caps: readonly string[];
  group: ShortcutGroup;
}

export const HELP_ROWS: readonly HelpRow[] = [
  { labelKey: 'shortcuts.add', caps: ['N'], group: 'anywhere' },
  { labelKey: 'shortcuts.search', caps: ['/'], group: 'anywhere' },
  { labelKey: 'shortcuts.sections', caps: ['1', '2', '3', '4', '5'], group: 'anywhere' },
  { labelKey: 'shortcuts.help', caps: ['?'], group: 'anywhere' },
  { labelKey: 'shortcuts.escape', caps: ['Esc'], group: 'anywhere' },
  { labelKey: 'shortcuts.move', caps: ['J', 'K'], group: 'inList' },
  { labelKey: 'shortcuts.moveArrows', caps: ['↓', '↑'], group: 'inList' },
  { labelKey: 'shortcuts.open', caps: ['Enter'], group: 'inList' },
  { labelKey: 'shortcuts.shoppingAdd', caps: ['A'], group: 'inList' },
  { labelKey: 'shortcuts.shoppingPrint', caps: ['P'], group: 'inList' },
  { labelKey: 'shortcuts.use', caps: ['U'], group: 'onItem' },
  { labelKey: 'shortcuts.replaced', caps: ['R'], group: 'onItem' },
  { labelKey: 'shortcuts.edit', caps: ['E'], group: 'onItem' },
  { labelKey: 'shortcuts.undo', caps: ['Ctrl', 'Z'], group: 'onItem' },
];

/** Every action in the handler has a row in the help dialog (checked by a unit test). */
export const HELP_FOR_ACTION: Record<ShortcutAction, HelpRow['labelKey']> = {
  add: 'shortcuts.add',
  search: 'shortcuts.search',
  dashboard: 'shortcuts.sections',
  inventory: 'shortcuts.sections',
  expiring: 'shortcuts.sections',
  shopping: 'shortcuts.sections',
  settings: 'shortcuts.sections',
  help: 'shortcuts.help',
  escape: 'shortcuts.escape',
  down: 'shortcuts.move',
  up: 'shortcuts.move',
  open: 'shortcuts.open',
  use: 'shortcuts.use',
  replaced: 'shortcuts.replaced',
  edit: 'shortcuts.edit',
  pageAdd: 'shortcuts.shoppingAdd',
  pagePrint: 'shortcuts.shoppingPrint',
};
