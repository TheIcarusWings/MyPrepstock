// SPDX-License-Identifier: GPL-3.0-only
// When a single-key shortcut may fire (docs/design/desktop-web.md §6 rule 1, owner decision 6):
// never while focus is in an input, textarea, select or contenteditable; never while a dialog other
// than the shortcuts dialog is open (Esc excepted, which the dialog handles itself); never with
// Ctrl, Alt or Meta held. Pure, so it is unit-tested without a browser.

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  target: EventTarget | null;
  /** IME composition in progress. */
  isComposing?: boolean;
}

/** Inputs that take no text: a shortcut may still fire while one of these has focus. */
const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'reset', 'submit']);

/** True when `el` takes typed text: input, textarea, select, contenteditable (or inside one). */
export function isTypingTarget(el: unknown): boolean {
  if (!el || typeof el !== 'object' || !('tagName' in el)) return false;
  const node = el as HTMLElement;
  const tag = String(node.tagName).toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') {
    const type = (node.getAttribute?.('type') ?? 'text').toLowerCase();
    return !NON_TEXT_INPUTS.has(type);
  }
  if (tag === 'ion-input' || tag === 'ion-textarea' || tag === 'ion-searchbar' || tag === 'ion-select') return true;
  if (node.isContentEditable) return true;
  const editable = node.getAttribute?.('contenteditable');
  if (editable !== null && editable !== undefined && editable !== 'false') return true;
  return typeof node.closest === 'function' && node.closest('[contenteditable]:not([contenteditable="false"])') !== null;
}

export interface GuardContext {
  /** The "Keyboard shortcuts" switch. */
  enabled: boolean;
  /** A dialog, sheet or popover other than the shortcuts dialog is open. */
  dialogOpen: boolean;
}

/** May the global handler act on this key? */
export function shortcutAllowed(event: KeyLike, ctx: GuardContext): boolean {
  if (!ctx.enabled) return false;
  if (event.isComposing) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (isTypingTarget(event.target)) return false;
  if (ctx.dialogOpen) return false;
  return true;
}

/** Ctrl/⌘ + Z (Undo while the Undo toast shows): allowed outside text fields, with nothing else held. */
export function isUndoChord(event: KeyLike & { shiftKey?: boolean }): boolean {
  if (event.key.toLowerCase() !== 'z' || event.altKey || event.shiftKey) return false;
  if (!(event.ctrlKey || event.metaKey)) return false;
  return !isTypingTarget(event.target);
}

/** Overlays that count as an open dialog for rule 1 (the shortcuts dialog is excluded by id). */
const OVERLAY_SELECTOR = [
  'ion-modal.show-modal',
  'ion-popover.popover-viewport',
  'ion-popover.show-popover',
  'ion-action-sheet',
  'ion-alert',
  '[aria-modal="true"]',
  '.mp-exp-scrim',
  '.mp-desk-popover',
].join(',');

/** Is a dialog other than the shortcuts dialog open in `doc`? */
export function dialogOpenIn(doc: Document, exceptId = 'mp-shortcuts-dialog'): boolean {
  for (const el of Array.from(doc.querySelectorAll(OVERLAY_SELECTOR))) {
    if (el.closest(`#${exceptId}`) || el.id === exceptId) continue;
    if (el instanceof HTMLElement && el.closest('[hidden], .overlay-hidden')) continue;
    return true;
  }
  return false;
}
