// SPDX-License-Identifier: GPL-3.0-only
// Pure view model of the Expiring screen (docs/architecture.md 8.4, 8.5, 8.13). No React here.
import type { Thresholds } from '../../../domain/expiry';
import type { ExpiryBucket, Id, LocalDate } from '../../../domain/types';
import type { Operations } from '../../hooks/useOperations';
import type { DueEntry, DueList } from '../../hooks/useReadiness';

export type SectionId = 'expired' | 'd7' | 'd30' | 'd90' | 'later';
/** One of the five row actions of §8.13 (`expiringAction`). */
export type RowAction = Parameters<Operations['expiringAction']>[1];
export type OrderMode = 'urgency' | 'oldest';

export interface Section {
  id: SectionId;
  /** The configured threshold of the section ("Within 7 days"); `null` for expired and later. */
  days: number | null;
  entries: DueEntry[];
}

/** "Next after that" shows the first five unsnoozed `later` batches (§8.4). */
export const NEXT_AFTER_LIMIT = 5;

const ACTIONABLE: readonly SectionId[] = ['expired', 'd7', 'd30', 'd90'];

/**
 * Sections of the "By urgency" view, in order, empty ones left out. Snoozed batches leave the four
 * actionable sections (and "Next after that") until `snoozedUntil` (§8.4).
 */
export function buildSections(due: DueList, thresholds: Thresholds): Section[] {
  const days: Record<SectionId, number | null> = {
    expired: null,
    d7: thresholds[2].days,
    d30: thresholds[1].days,
    d90: thresholds[0].days,
    later: null,
  };
  const live = due.entries.filter((e) => !e.info.snoozed);
  const sections: Section[] = ACTIONABLE.map((id) => ({
    id,
    days: days[id],
    entries: live.filter((e) => e.info.bucket === (id as ExpiryBucket)),
  }));
  sections.push({
    id: 'later',
    days: null,
    entries: live.filter((e) => e.info.bucket === 'later').slice(0, NEXT_AFTER_LIMIT),
  });
  return sections.filter((s) => s.entries.length > 0);
}

/** Total quantity of each product over all its live batches ("2 of 5 packs"). */
export function productTotals(due: DueList): Map<Id, number> {
  const totals = new Map<Id, number>();
  for (const { batch } of due.entries) {
    totals.set(batch.productId, (totals.get(batch.productId) ?? 0) + batch.quantity);
  }
  return totals;
}

/** S6: the earliest due date among unsnoozed batches that are not yet to act on, if any. */
export function nextDueDate(due: DueList): LocalDate | null {
  for (const e of due.entries) {
    if (!e.info.snoozed && e.info.bucket === 'later' && e.info.dueDate !== null) return e.info.dueDate;
  }
  return null;
}

/** The visible text of the due badge where the Expiring list differs from Inventory. */
export type BadgeText =
  | { kind: 'default' }
  | { kind: 'daysAgo'; count: number }
  | { kind: 'days'; count: number }
  | { kind: 'refill'; count: number };

export function badgeText(entry: DueEntry): BadgeText {
  const { bucket, kind, daysLeft } = entry.info;
  if (daysLeft === null || bucket === 'none') return { kind: 'default' };
  if (kind === 'refill') {
    return bucket === 'expired' ? { kind: 'default' } : { kind: 'refill', count: daysLeft };
  }
  if (bucket === 'expired') return { kind: 'daysAgo', count: -daysLeft };
  if (bucket === 'later') return { kind: 'days', count: daysLeft };
  return { kind: 'default' };
}
