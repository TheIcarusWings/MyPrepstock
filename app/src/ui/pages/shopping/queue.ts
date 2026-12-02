// SPDX-License-Identifier: GPL-3.0-only
// "Add what you bought" (docs/design/shopping-list.md SL 8): there is no stored queue; the queue is
// the ticked lines, in shop order. Each line opens the existing add flow with the item and the amount
// filled in, and `shopping=<lineId>` so its save clears the line. A gap line with no product (Any, or
// no candidate) opens the scanner for that line; "Scan them instead" scans for any ticked line.
import { shopOrder, type ShoppingLine } from '../../../domain/shopping';
import type { Category, Product } from '../../../domain/types';
import { addBatchPath, addKindPath, scanPath } from '../../../routes';
import { getAppMode } from '../../theme/mode';

/** The ticked lines, in shop order (left-out lines are never in the basket). */
export function queueLines(
  lines: readonly ShoppingLine[],
  categories: readonly Category[],
  nameOf: (line: ShoppingLine) => string,
  locale?: string,
): ShoppingLine[] {
  return shopOrder(
    lines.filter((l) => l.checked && !l.leftOut),
    categories,
    nameOf,
    locale,
  ).flatMap((g) => g.lines);
}

/** What the line's add will ask (the queue's sub-line, artboard 137). */
export function asksOf(line: ShoppingLine, products: readonly Product[]): 'asksDate' | 'asksDateRemoves' | 'newItem' {
  if ((line.rep && line.rep.expiredBatchIds.length > 0) || line.replacesBatchId) return 'asksDateRemoves';
  if (line.kind === 'manual' || (line.kind === 'gap' && !line.productId)) return 'newItem';
  if (line.kind === 'essential') {
    const linked = products.filter((p) => p.deletedAt === null && p.essentialId === line.essential?.id);
    return linked.length === 1 ? 'asksDate' : 'newItem';
  }
  return 'asksDate';
}

/* ------------------------------------------------------------------ scanning for the queue */

/** The line (or `queue`) the scanner reads for, set by the tap that opened it (like scanPlace.ts). */
let scanFor: string | null = null;

export function setQueueScan(value: string | null): void {
  scanFor = value;
}

/** The `shopping` value of a scan address, only while that tap set it. */
export function queueScanIs(value: string | null | undefined): string | null {
  return value && value === scanFor ? value : null;
}

/** The add flow (or the scanner) for one queued line (SL 8 table). */
export function addPathForLine(line: ShoppingLine): string {
  const shopping = line.id;
  const quantity = line.count !== null && line.count > 0 ? String(Math.min(line.count, 9999)) : null;
  if (line.kind === 'essential' && line.essential) {
    return addKindPath('item', {
      essential: line.essential.id,
      location: line.section === 'bag' && !line.essentialReason?.startsWith('checklist') ? line.bagId : null,
      shopping,
      quantity,
    });
  }
  if (line.kind === 'manual') return addKindPath('item', { name: line.name, shopping, quantity });
  const location = line.gap?.bagId ?? null;
  if (line.productId) return addBatchPath(line.productId, { shopping, quantity, location });
  setQueueScan(shopping);
  return scanPath(getAppMode(), { shopping, location });
}

/** "Scan them instead" (SL 8): a scanned product that matches a ticked line runs that line's flow. */
export function queueScanPath(): string {
  setQueueScan('queue');
  return scanPath(getAppMode(), { shopping: 'queue' });
}
