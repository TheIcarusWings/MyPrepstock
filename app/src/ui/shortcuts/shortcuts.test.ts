// SPDX-License-Identifier: GPL-3.0-only
// Keyboard shortcuts of the desktop layout (docs/design/desktop-web.md §6; owner decision 6): the
// guard (never in a text field, never with a modifier, never over a dialog), the registry and the
// handler's dispatch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dialogOpenIn, isTypingTarget, isUndoChord, shortcutAllowed, type KeyLike } from './guard';
import { actionForKey, HELP_FOR_ACTION, HELP_ROWS, SHORTCUTS } from './registry';
import { handleKey, pageKeysFor, type GlobalActions } from './useShortcuts';

function key(k: string, target: EventTarget | null = document.body, mods: Partial<KeyLike> = {}): KeyLike {
  return { key: k, ctrlKey: false, altKey: false, metaKey: false, target, ...mods };
}

function el(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host.firstElementChild as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('isTypingTarget', () => {
  it.each([
    ['<input type="text">', true],
    ['<input type="search">', true],
    ['<input>', true],
    ['<input type="number">', true],
    ['<textarea></textarea>', true],
    ['<select><option>a</option></select>', true],
    ['<div contenteditable="true">x</div>', true],
    ['<input type="checkbox">', false],
    ['<input type="radio">', false],
    ['<button>x</button>', false],
    ['<a href="/x">x</a>', false],
    ['<div>x</div>', false],
  ])('%s → %s', (html, expected) => {
    expect(isTypingTarget(el(html))).toBe(expected);
  });

  it('counts an element inside a contenteditable', () => {
    const host = el('<div contenteditable="true"><span id="in">x</span></div>');
    expect(isTypingTarget(host.querySelector('#in'))).toBe(true);
  });

  it('is false for nothing or a non-element', () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
  });
});

describe('shortcutAllowed (§6 rule 1)', () => {
  const on = { enabled: true, dialogOpen: false };

  it('lets a single key through on the page', () => {
    expect(shortcutAllowed(key('n'), on)).toBe(true);
  });

  it('never fires while focus is in an input, textarea, select or contenteditable', () => {
    for (const html of ['<input>', '<textarea></textarea>', '<select></select>', '<p contenteditable="true">x</p>']) {
      expect(shortcutAllowed(key('n', el(html)), on), html).toBe(false);
    }
  });

  it('never fires with Ctrl, Alt or Meta held', () => {
    expect(shortcutAllowed(key('n', document.body, { ctrlKey: true }), on)).toBe(false);
    expect(shortcutAllowed(key('n', document.body, { altKey: true }), on)).toBe(false);
    expect(shortcutAllowed(key('n', document.body, { metaKey: true }), on)).toBe(false);
  });

  it('never fires while a dialog is open, or when switched off, or while composing', () => {
    expect(shortcutAllowed(key('n'), { enabled: true, dialogOpen: true })).toBe(false);
    expect(shortcutAllowed(key('n'), { enabled: false, dialogOpen: false })).toBe(false);
    expect(shortcutAllowed(key('n', document.body, { isComposing: true }), on)).toBe(false);
  });
});

describe('isUndoChord', () => {
  it('is Ctrl+Z or ⌘+Z outside a text field', () => {
    expect(isUndoChord({ ...key('z'), ctrlKey: true })).toBe(true);
    expect(isUndoChord({ ...key('Z'), metaKey: true })).toBe(true);
    expect(isUndoChord(key('z'))).toBe(false);
    expect(isUndoChord({ ...key('z', el('<input>')), ctrlKey: true })).toBe(false);
    expect(isUndoChord({ ...key('z'), ctrlKey: true, shiftKey: true })).toBe(false);
  });
});

describe('dialogOpenIn', () => {
  it('sees an open modal, a popover or an aria-modal dialog, but not the shortcuts dialog', () => {
    expect(dialogOpenIn(document)).toBe(false);
    el('<ion-modal id="mp-shortcuts-dialog" class="show-modal"></ion-modal>');
    expect(dialogOpenIn(document)).toBe(false);
    el('<div role="dialog" aria-modal="true"></div>');
    expect(dialogOpenIn(document)).toBe(true);
  });

  it('counts the desktop popover menus', () => {
    el('<div class="mp-desk-popover"></div>');
    expect(dialogOpenIn(document)).toBe(true);
  });
});

describe('registry', () => {
  it('matches letters in either case and named keys as given', () => {
    expect(actionForKey('n')).toBe('add');
    expect(actionForKey('N')).toBe('add');
    expect(actionForKey('/')).toBe('search');
    expect(actionForKey('?')).toBe('help');
    expect(actionForKey('ArrowDown')).toBe('down');
    expect(actionForKey('j')).toBe('down');
    expect(actionForKey('K')).toBe('up');
    expect(actionForKey('Escape')).toBe('escape');
    expect(actionForKey('x')).toBeNull();
  });

  it('documents every action in the help dialog (the list cannot drift from the handler)', () => {
    const labels = new Set(HELP_ROWS.map((r) => r.labelKey));
    for (const s of SHORTCUTS) expect(labels.has(HELP_FOR_ACTION[s.action]), s.action).toBe(true);
  });
});

describe('handleKey', () => {
  function actions(patch: Partial<GlobalActions> = {}): GlobalActions & { run: ReturnType<typeof vi.fn> } {
    return {
      enabled: true,
      pathname: () => '/tabs/dashboard',
      helpOpen: () => false,
      closeHelp: vi.fn(),
      run: vi.fn(),
      ...patch,
    } as GlobalActions & { run: ReturnType<typeof vi.fn> };
  }
  const event = (k: string, target: EventTarget = document.body, mods: Partial<KeyboardEventInit> = {}) => {
    const e = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...mods });
    Object.defineProperty(e, 'target', { value: target });
    return e;
  };

  it('runs a global action on the page', () => {
    const a = actions();
    expect(handleKey(event('n'), a)).toBe(true);
    expect(a.run).toHaveBeenCalledWith('add');
    handleKey(event('3'), a);
    expect(a.run).toHaveBeenCalledWith('expiring');
  });

  it('does nothing while typing in the search field', () => {
    const a = actions();
    const field = el('<input type="search">');
    for (const k of ['n', '/', '1', '?', 'u', 'j']) expect(handleKey(event(k, field), a), k).toBe(false);
    expect(a.run).not.toHaveBeenCalled();
  });

  it('does nothing when switched off', () => {
    const a = actions({ enabled: false });
    expect(handleKey(event('n'), a)).toBe(false);
    expect(a.run).not.toHaveBeenCalled();
  });

  it('does nothing over an open dialog (Esc is left to the dialog)', () => {
    el('<div role="dialog" aria-modal="true"></div>');
    const a = actions();
    expect(handleKey(event('n'), a)).toBe(false);
    expect(handleKey(event('Escape'), a)).toBe(false);
  });

  it('prevents the browser default of / and ? (Firefox quick find)', () => {
    const a = actions();
    const e = event('/');
    handleKey(e, a);
    expect(e.defaultPrevented).toBe(true);
  });

  it('closes the shortcuts dialog with ? or Esc, and ignores the rest while it is open', () => {
    const a = actions({ helpOpen: () => true });
    expect(handleKey(event('n'), a)).toBe(false);
    expect(handleKey(event('Escape'), a)).toBe(true);
    expect(a.closeHelp).toHaveBeenCalled();
  });

  it('clicks Undo for Ctrl+Z while the Undo toast shows', () => {
    const host = el('<div><button class="mp-toast__action">Undo</button></div>');
    const button = host.querySelector('button') as HTMLButtonElement;
    Object.defineProperty(button, 'offsetParent', { value: document.body });
    const click = vi.spyOn(button, 'click');
    expect(handleKey(event('z', document.body, { ctrlKey: true }), actions())).toBe(true);
    expect(click).toHaveBeenCalled();
  });

  it('has no page handler for a path nobody registered', () => {
    expect(pageKeysFor('/tabs/nowhere')).toBeNull();
  });
});
