// SPDX-License-Identifier: GPL-3.0-only
// Master–detail URL state (docs/design/desktop-web.md §5) and the overlay path resolver (§5.2 rule 4).
import { afterEach, describe, expect, it } from 'vitest';
import {
  addDialogPath,
  addParamFor,
  addSearchFor,
  resolveOverlayPath,
  setOverlayHost,
  withParam,
} from '../../routes';
import { closeOp, moveSelection, selectedId, selectionPath, selectOp } from './selection';

describe('selection in the URL', () => {
  it('reads the selected id under a base path, decoded', () => {
    expect(selectedId('/tabs/inventory', '/tabs/inventory')).toBeNull();
    expect(selectedId('/tabs/inventory/', '/tabs/inventory')).toBeNull();
    expect(selectedId('/tabs/inventory/p_jerrican', '/tabs/inventory')).toBe('p_jerrican');
    expect(selectedId('/tabs/inventory/a%20b', '/tabs/inventory')).toBe('a b');
    expect(selectedId('/tabs/expiring/b_milk', '/tabs/inventory')).toBeNull();
  });

  it('writes the selection path and the bare list', () => {
    expect(selectionPath('/tabs/inventory', 'p_x')).toBe('/tabs/inventory/p_x');
    expect(selectionPath('/tabs/inventory', 'a b')).toBe('/tabs/inventory/a%20b');
    expect(selectionPath('/tabs/inventory', null)).toBe('/tabs/inventory');
  });

  it('round-trips: a reload of the selection URL selects the same item', () => {
    const id = 'p_água/1';
    expect(selectedId(selectionPath('/tabs/inventory', id), '/tabs/inventory')).toBe(id);
  });

  it('pushes a pointer selection and replaces a keyboard move (§5.2 rule 2)', () => {
    expect(selectOp('pointer')).toBe('push');
    expect(selectOp('keyboard')).toBe('replace');
  });

  it('closes back to the list when the selection was pushed from it, else pushes the list', () => {
    expect(closeOp({ mpFromList: true })).toBe('back');
    expect(closeOp({})).toBe('push');
    expect(closeOp(undefined)).toBe('push');
    expect(closeOp(null)).toBe('push');
  });

  it('moves the selection within the rows, clamped at both ends', () => {
    const ids = ['a', 'b', 'c'];
    expect(moveSelection(ids, null, 1)).toBe('a');
    expect(moveSelection(ids, null, -1)).toBe('c');
    expect(moveSelection(ids, 'a', 1)).toBe('b');
    expect(moveSelection(ids, 'c', 1)).toBe('c');
    expect(moveSelection(ids, 'a', -1)).toBe('a');
    expect(moveSelection(ids, 'gone', 1)).toBe('a');
    expect(moveSelection([], null, 1)).toBeNull();
  });
});

describe('dialogs as a query parameter (§5.2 rule 4)', () => {
  afterEach(() => setOverlayHost(null));

  it('flattens the /add query into ?add= and back', () => {
    expect(addParamFor('?barcode=5601045300150')).toBe('barcode:5601045300150');
    expect(addParamFor('?productId=p_x')).toBe('product:p_x');
    expect(addParamFor('?kind=water')).toBe('water');
    expect(addParamFor('')).toBe('item');
    expect(addSearchFor('scan')).toBeNull();
    expect(addSearchFor('barcode:123')).toBe('?barcode=123');
    expect(addSearchFor('product:p_x')).toBe('?productId=p_x');
    expect(addSearchFor('water')).toBe('?kind=water');
  });

  it('sets and removes a parameter, keeping the others', () => {
    expect(withParam({ pathname: '/tabs/inventory', search: '?filter=notCounted' }, 'add', 'scan')).toBe(
      '/tabs/inventory?filter=notCounted&add=scan',
    );
    expect(withParam({ pathname: '/tabs/inventory', search: '?add=scan' }, 'add', null)).toBe('/tabs/inventory');
  });

  it('opens the dialog over the current path, replacing an open one', () => {
    expect(addDialogPath({ pathname: '/tabs/inventory/p_x', search: '?add=item' }, 'scan')).toBe(
      '/tabs/inventory/p_x?add=scan',
    );
  });

  it('leaves every path alone on the phone layout', () => {
    expect(resolveOverlayPath('/add?productId=p_x')).toBe('/add?productId=p_x');
    expect(resolveOverlayPath('/scan')).toBe('/scan');
    expect(resolveOverlayPath('/kit-review')).toBe('/kit-review');
  });

  it('turns /add, /scan and /kit-review into dialogs over the tab path on desktop', () => {
    setOverlayHost(() => ({ pathname: '/tabs/expiring/b_milk', search: '' }));
    expect(resolveOverlayPath('/add?productId=p_milk')).toBe('/tabs/expiring/b_milk?add=product:p_milk');
    expect(resolveOverlayPath('/add?barcode=5601045300150')).toBe('/tabs/expiring/b_milk?add=barcode:5601045300150');
    expect(resolveOverlayPath('/add')).toBe('/tabs/expiring/b_milk?add=item');
    expect(resolveOverlayPath('/scan')).toBe('/tabs/expiring/b_milk?add=scan');
    expect(resolveOverlayPath('/tabs/scan')).toBe('/tabs/expiring/b_milk?add=scan');
    expect(resolveOverlayPath('/kit-review')).toBe('/tabs/expiring/b_milk?dialog=kit-review');
    expect(resolveOverlayPath('/tabs/inventory/p_x')).toBe('/tabs/inventory/p_x');
  });
});
