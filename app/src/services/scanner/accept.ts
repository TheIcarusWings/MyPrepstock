// SPDX-License-Identifier: GPL-3.0-only
// The scan accept rule (docs/architecture.md 10.1 rules 1 and 6, 16.4 E2). Pure: time comes in as
// an argument so the rule is tested without a camera or a clock.
import { isAcceptableScan } from '../../domain/barcode';
import type { Barcode } from '../../domain/types';
import type { ScanFormat } from './types';

export interface Detected {
  barcode: Barcode;
  format: ScanFormat;
}

/**
 * Maps what zxing reports to what the app stores. zxing returns UPC-A and UPC-E as 13 digits with
 * a leading zero (the EAN-13 form). A 13-digit code starting with 0 is a UPC-A in GS1 terms, so it
 * is kept as the 12 digits printed on the pack ("stored as scanned", rule 1); lookup also tries the
 * 13-digit form (section 9.1). UPC-E arrives already expanded to its UPC-A digits, which is what
 * product databases index. Anything else returns null.
 */
export function normaliseDetected(rawValue: string, format: string): Detected | null {
  if (!/^\d+$/.test(rawValue)) return null;
  if (format !== 'ean_13' && format !== 'ean_8' && format !== 'upc_a' && format !== 'upc_e')
    return null;
  if (rawValue.length === 13 && rawValue.startsWith('0') && format !== 'ean_8') {
    return { barcode: rawValue.slice(1), format: format === 'ean_13' ? 'upc_a' : format };
  }
  return { barcode: rawValue, format };
}

export interface AcceptFilterOptions {
  /** Same value must be read in this many consecutive frames (rule 6: 2). */
  confirmations?: number;
  /** The same value is not emitted again within this window (rule 6: 3 s). */
  repeatMs?: number;
}

export interface AcceptFilter {
  /**
   * Feeds the result of one decoded frame (null = nothing read). Returns the barcode to emit, or
   * null. Codes with a bad check digit are ignored silently (E2).
   */
  push(frame: Detected | null, nowMs: number): Detected | null;
  /** Forgets the running streak (after pause/resume); the repeat window is kept. */
  resetStreak(): void;
}

export function createAcceptFilter(options: AcceptFilterOptions = {}): AcceptFilter {
  const confirmations = options.confirmations ?? 2;
  const repeatMs = options.repeatMs ?? 3000;
  let streakValue: string | null = null;
  let streak = 0;
  let lastEmitted: { value: string; at: number } | null = null;

  return {
    push(frame, nowMs) {
      if (!frame || !isAcceptableScan(frame.barcode)) {
        streakValue = null;
        streak = 0;
        return null;
      }
      if (frame.barcode === streakValue) streak += 1;
      else {
        streakValue = frame.barcode;
        streak = 1;
      }
      if (streak < confirmations) return null;
      if (lastEmitted && lastEmitted.value === frame.barcode && nowMs - lastEmitted.at < repeatMs) {
        return null;
      }
      lastEmitted = { value: frame.barcode, at: nowMs };
      streakValue = null;
      streak = 0;
      return frame;
    },
    resetStreak() {
      streakValue = null;
      streak = 0;
    },
  };
}
