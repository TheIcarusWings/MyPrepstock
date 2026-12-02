// SPDX-License-Identifier: GPL-3.0-only
// docs/design/shopping-list.md SL 8: "Scan them instead" and a gap line with no product open the
// scanner for the shopping list. The Scan tab remembers its last address, `?shopping=` included, so
// the address counts only while the tap that opened the scanner set it (like scanPlace.ts); leaving
// the scanner for anything but the add flow clears it.
let scanFor: string | null = null;

export function setScanShopping(value: string | null): void {
  scanFor = value;
}

/** The `shopping` value of a scan address (a line id or `queue`), only while that tap set it. */
export function scanShoppingIs(value: string | null | undefined): string | null {
  return value && value === scanFor ? value : null;
}
