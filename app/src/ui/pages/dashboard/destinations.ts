// SPDX-License-Identifier: GPL-3.0-only
// Where the Dashboard's rows and buttons lead (docs/architecture.md 11.5, 19 T8). Kept in one place
// so the screens that do not exist yet only need a constant changed.
import { ROUTES } from '../../../routes';
import type { AppMode } from '../../theme/mode';

/**
 * The add flow (`ROUTES.add`, T16). Until that task lands, AppShell routes `/add` to the Scan
 * screen, which already offers manual entry and "Add without barcode".
 */
export const ADD_ROUTE: string = ROUTES.add;

/** The Scan screen itself: a tab on iOS, a full-screen page on Material. */
export function scanRoute(mode: AppMode): string {
  return mode === 'md' ? ROUTES.scanFull : ROUTES.scanTab;
}

/**
 * The essentials checklist list (T13 Kit review uses it too). Until a checklist screen exists,
 * Inventory reads the query as "Checklist items only" (inventory/model.ts `filtersFromQuery`).
 */
export const CHECKLIST_ROUTE = `${ROUTES.inventory}?view=checklist`;

/** The inventory filtered to products that are not counted in the cover ("To complete only"). */
export const NOT_COUNTED_ROUTE = `${ROUTES.inventory}?filter=notCounted`;

/** Dog food and every other row that only needs the inventory. */
export const INVENTORY_ROUTE = ROUTES.inventory;

export const EXPIRING_ROUTE = ROUTES.expiring;
