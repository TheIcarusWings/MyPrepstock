// SPDX-License-Identifier: GPL-3.0-only
// Linking a product to a checklist line (docs/design/add-essentials.md E 6 rules 5 and 6): one local
// write of `essentialId`, undone by writing `null` back. A link made in the add flow is announced to
// the picker the user returns to, so its Undo toast shows there. Small and free of React, so the add
// flow can use it without loading the picker.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Id } from '../../../domain/types';
import type { Repositories } from '../../../services/types';

export async function linkProduct(
  products: Repositories['products'],
  productId: Id,
  essentialId: string | null,
): Promise<void> {
  await products.update(productId, { essentialId });
}

export interface LinkNotice {
  productId: Id;
  message: string;
}

let pending: LinkNotice | null = null;

/** The add flow linked a product and is leaving: the picker shows the toast. */
export function announceLink(notice: LinkNotice): void {
  pending = notice;
}

/** The notice waiting for the picker, once. */
export function takeLinkNotice(): LinkNotice | null {
  const notice = pending;
  pending = null;
  return notice;
}

/**
 * "Scan its barcode" from a checklist line (E 4): what is scanned next is linked to this line. The
 * line is also in the scanner's address (`?essential=`), but the Scan tab remembers its last
 * address, so the address alone would link every later scan to it. The scanner trusts the address
 * only while the line is set here: set by the tap, cleared when the scanner is left.
 */
let scanLine: string | null = null;

export function setScanLine(essentialId: string | null): void {
  scanLine = essentialId;
}

export function scanLineIs(essentialId: string | null): boolean {
  return essentialId !== null && scanLine === essentialId;
}

/**
 * The picker opened the add flow at this path: "Add another essential" goes back to it instead of
 * stacking a second picker (E 7.4 button 1).
 */
let openedFromPicker: string | null = null;

export function markOpenedFromPicker(path: string | null): void {
  openedFromPicker = path;
}

export function openedFromPickerAt(): string | null {
  return openedFromPicker;
}
