// SPDX-License-Identifier: GPL-3.0-only
// "Scan into Car kit" (go-bag G 8.5 rule 2): what is scanned goes into that bag, for that scan only.
// The bag is in the scanner's address (`?location=`), but the Scan tab remembers its last address,
// so the address alone would send every later scan from the tab bar into the bag. As with a
// checklist line (essentials/linking.ts, `?essential=`), the scanner trusts the address only while
// the place was set by the tap that opened it, and forgets it once the scanner is left.
import { extrasOf, ROUTES } from '../../../routes';

let place: string | null = null;

/** The place the next scans go into; `null` for a plain scan. */
export function setScanPlace(locationId: string | null): void {
  place = locationId;
}

/** True when `locationId` (from the address) was set by the tap that opened the scanner. */
export function scanPlaceIs(locationId: string | null): boolean {
  return locationId !== null && place === locationId;
}

/**
 * For the pages' navigation helpers: a path to the scanner sets its place (or none) before it
 * opens; any other path leaves it as it is.
 */
export function noteScanPath(path: string): void {
  const [pathname = '', search = ''] = path.split(/(?=\?)/);
  if (pathname !== ROUTES.scanTab && pathname !== ROUTES.scanFull) return;
  place = extrasOf(search).location ?? null;
}
