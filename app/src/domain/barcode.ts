// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — barcode normalisation and GS1 check digit (architecture.md §9.1, §10.1).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { Barcode } from './types';

/**
 * Strips spaces and hyphens, then requires 8–14 digits. The value is otherwise kept exactly as given
 * (no padding, so a 12-digit UPC-A stays 12 digits). `null` = "does not look like a barcode".
 */
export function normaliseBarcode(input: string): Barcode | null {
  const cleaned = input.trim().replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(cleaned) ? cleaned : null;
}

/** GS1 mod-10 check digit of the payload (every digit except the last). */
export function checkDigitFor(payload: string): number {
  let sum = 0;
  for (let i = 0; i < payload.length; i++) {
    const digit = Number(payload[payload.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** True for a well-formed EAN-8, UPC-A, EAN-13 or GTIN-14 with a correct check digit. */
export function hasValidCheckDigit(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  return checkDigitFor(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** Scan accept rule: well-formed and a valid check digit. */
export function isAcceptableScan(input: string): boolean {
  const code = normaliseBarcode(input);
  return code !== null && hasValidCheckDigit(code);
}
