// SPDX-License-Identifier: GPL-3.0-only
// Where the Dashboard's rows and buttons lead (docs/architecture.md 11.5, 19 T8). Kept in one place
// so the screens that do not exist yet only need a constant changed.
import { ROUTES } from '../../../routes';
import type { AppMode } from '../../theme/mode';

/**
 * The add flow (`ROUTES.add`, T16). Until that task lands there is no `/add` route, so adding goes
 * through the Scan screen, which already offers manual entry and "Add without barcode". `/scan` is
 * the full-screen page on Material and redirects to the Scan tab on iOS. When T16 is merged, this
 * is the one line to change: `export const ADD_ROUTE = ROUTES.add;`.
 */
export const ADD_ROUTE: string = ROUTES.scanFull;

/** The Scan screen itself: a tab on iOS, a full-screen page on Material. */
export function scanRoute(mode: AppMode): string {
  return mode === 'md' ? ROUTES.scanFull : ROUTES.scanTab;
}

/**
 * The essentials checklist list (T9 Inventory, T13 Kit review use it too). Inventory reads the
 * query; until it does, the link lands on the plain Inventory tab.
 */
export const CHECKLIST_ROUTE = `${ROUTES.inventory}?view=checklist`;

/** The inventory filtered to products that are not counted in the cover. */
export const NOT_COUNTED_ROUTE = `${ROUTES.inventory}?filter=notCounted`;

/** Dog food and every other row that only needs the inventory. */
export const INVENTORY_ROUTE = ROUTES.inventory;

export const EXPIRING_ROUTE = ROUTES.expiring;
