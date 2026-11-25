// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the pure reminder planner (architecture.md §10.3, ADR-0006).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
//
// Data in, the full list of reminders out. No I/O, no clock: "now" arrives as an argument. The
// scheduler (services/notifications/scheduler.ts) assigns ids, writes the text and reconciles the
// result with the OS.

import { addDays } from './dates';
import { dueDateOf } from './expiry';
import type { Batch, Id, LocalDate, Location, PlannedReminder, Product, Settings } from './types';

/** A planned reminder before the scheduler gives it an id, a content hash and a state. */
export type PlannedReminderDraft = Omit<
  PlannedReminder,
  'notificationId' | 'contentHash' | 'state'
>;

/** §10.3.2: what the OS is handed at most, on every platform (iOS keeps 64 pending). */
export const NOTIFICATION_BUDGET = 60;

/** §10.3.7: an in-app reminder stays listed until its due date is this many days old. */
export const IN_APP_WINDOW_DAYS = 30;

export interface PlanInput {
  today: LocalDate;
  /** Local wall-clock time, `YYYY-MM-DDTHH:mm`. */
  nowLocal: string;
  settings: Pick<
    Settings,
    'alertThresholds' | 'notificationTime' | 'kitReviewEnabled' | 'waterRotationMonths'
  >;
  batches: readonly Batch[];
  products: readonly Product[];
  locations: readonly Location[];
  nextKitReviewOn: LocalDate | null;
}

/* ------------------------------------------------------------------ */
/* Keys and ids (§10.3.3)                                              */
/* ------------------------------------------------------------------ */

export const expiryKey = (dueDate: LocalDate, days: number) => `exp:${dueDate}:${days}`;
export const refillKey = (dueDate: LocalDate, days: number) => `refill:${dueDate}:${days}`;
export const kitKey = (date: LocalDate) => `kit:${date}`;
export const snoozeKey = (batchId: Id, date: LocalDate) => `snooze:${batchId}:${date}`;

/** UTF-8 bytes of a string (keys are ASCII except user ids, which may not be). */
function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** 32-bit FNV-1a over the UTF-8 bytes, unsigned. */
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (const b of utf8(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** `fnv1a32(key) & 0x7fffffff`, 0 mapped to 1: a positive 31-bit id for the OS. */
export function notificationIdOf(key: string): number {
  return fnv1a32(key) & 0x7fffffff || 1;
}

const MAX_ID = 0x7fffffff;

/**
 * Ids for a plan (§10.3.3). A key that already has a stored id keeps it; the others take their
 * hash, and on a collision the later key (in plan order) takes `id + 1` until free.
 */
export function assignIds(
  keys: readonly string[],
  stored: ReadonlyMap<string, number>,
): Map<string, number> {
  const ids = new Map<string, number>();
  const used = new Set<number>();
  for (const key of keys) {
    const id = stored.get(key);
    if (id !== undefined && !used.has(id)) {
      ids.set(key, id);
      used.add(id);
    }
  }
  for (const key of keys) {
    if (ids.has(key)) continue;
    let id = notificationIdOf(key);
    while (used.has(id)) id = id >= MAX_ID ? 1 : id + 1;
    ids.set(key, id);
    used.add(id);
  }
  return ids;
}

/* ------------------------------------------------------------------ */
/* Planner (§10.3.1)                                                   */
/* ------------------------------------------------------------------ */

const fireAt = (date: LocalDate, time: string) => `${date}T${time}`;

const isLiveBatch = (b: Batch) => b.deletedAt === null && b.quantity >= 1;

interface Due {
  batch: Batch;
  kind: 'expiry' | 'refill';
  dueDate: LocalDate;
}

/** Live batches with a due date: expiry for standard products, refill-by for self-filled water. */
function dueBatches(input: PlanInput): Due[] {
  const products = new Map(
    input.products.filter((p) => p.deletedAt === null).map((p) => [p.id, p]),
  );
  const out: Due[] = [];
  for (const batch of input.batches) {
    if (!isLiveBatch(batch)) continue;
    const product = products.get(batch.productId);
    if (!product) continue;
    const { dueDate, kind } = dueDateOf(batch, product, input.settings.waterRotationMonths);
    if (dueDate === null || kind === 'none') continue;
    // A standard product follows its label date, a self-filled container its fill date (§8.8).
    if (kind === 'expiry' && product.kind !== 'standard') continue;
    out.push({ batch, kind, dueDate });
  }
  return out;
}

/** Threshold reminders, one per (kind, due date, threshold), each listing its batches. */
function thresholdDrafts(
  input: PlanInput,
  keep: (fireAtLocal: string, dueDate: LocalDate) => boolean,
) {
  const groups = new Map<string, PlannedReminderDraft>();
  const time = input.settings.notificationTime;
  for (const { batch, kind, dueDate } of dueBatches(input)) {
    for (const threshold of input.settings.alertThresholds) {
      if (!threshold.enabled) continue;
      const date = addDays(dueDate, -threshold.days);
      const at = fireAt(date, time);
      if (!keep(at, dueDate)) continue;
      // A batch snoozed past the fire date is left out ("Remind me in 7 days" has its own reminder).
      if (batch.snoozedUntil !== null && batch.snoozedUntil > date) continue;
      const key =
        kind === 'expiry' ? expiryKey(dueDate, threshold.days) : refillKey(dueDate, threshold.days);
      const group = groups.get(key);
      if (group) group.batchIds.push(batch.id);
      else
        groups.set(key, {
          key,
          kind,
          fireAtLocal: at,
          dueDate,
          thresholdDays: threshold.days,
          batchIds: [batch.id],
        });
    }
  }
  return [...groups.values()];
}

function snoozeDrafts(
  input: PlanInput,
  keep: (fireAtLocal: string, dueDate: LocalDate) => boolean,
) {
  const out: PlannedReminderDraft[] = [];
  const time = input.settings.notificationTime;
  for (const { batch, dueDate } of dueBatches(input)) {
    if (batch.snoozedUntil === null) continue;
    const at = fireAt(batch.snoozedUntil, time);
    if (!keep(at, batch.snoozedUntil)) continue;
    out.push({
      key: snoozeKey(batch.id, batch.snoozedUntil),
      kind: 'snooze',
      fireAtLocal: at,
      dueDate,
      thresholdDays: null,
      batchIds: [batch.id],
    });
  }
  return out;
}

function kitDraft(input: PlanInput): PlannedReminderDraft | null {
  if (!input.settings.kitReviewEnabled || input.nextKitReviewOn === null) return null;
  return {
    key: kitKey(input.nextKitReviewOn),
    kind: 'kitReview',
    fireAtLocal: fireAt(input.nextKitReviewOn, input.settings.notificationTime),
    dueDate: input.nextKitReviewOn,
    thresholdDays: null,
    batchIds: [],
  };
}

/** Plan order (§10.3.2): fire time, then threshold (smallest first), then key. */
export function compareDrafts(a: PlannedReminderDraft, b: PlannedReminderDraft): number {
  if (a.fireAtLocal !== b.fireAtLocal) return a.fireAtLocal < b.fireAtLocal ? -1 : 1;
  const ta = a.thresholdDays ?? -1;
  const tb = b.thresholdDays ?? -1;
  if (ta !== tb) return ta - tb;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function finish(drafts: PlannedReminderDraft[]): PlannedReminderDraft[] {
  for (const d of drafts) d.batchIds.sort();
  return drafts.sort(compareDrafts);
}

/**
 * Every reminder still to come (§10.3.1): only those with `fireAtLocal > nowLocal`, so a threshold
 * that has already passed is skipped, never fired late. Sorted in plan order.
 */
export function planReminders(input: PlanInput): PlannedReminderDraft[] {
  const future = (at: string) => at > input.nowLocal;
  const kit = kitDraft(input);
  return finish([
    ...thresholdDrafts(input, future),
    ...snoozeDrafts(input, future),
    ...(kit && future(kit.fireAtLocal) ? [kit] : []),
  ]);
}

/**
 * The reminders that are due now, for the in-app list (§10.3.7): for each due date the latest
 * threshold that has passed (an earlier one is superseded by it), the kit review once its date has
 * come, and "Remind me in 7 days" once it has arrived; none whose due date is more than 30 days
 * old. Used where notifications are not delivered (PWA, permission off), so a reminder whose time
 * passed before it could be planned still reaches the user.
 */
export function dueReminders(input: PlanInput): PlannedReminderDraft[] {
  const oldest = addDays(input.today, -IN_APP_WINDOW_DAYS);
  const due = (at: string, dueDate: LocalDate) => at <= input.nowLocal && dueDate >= oldest;
  const latest = new Map<string, PlannedReminderDraft>();
  for (const draft of thresholdDrafts(input, due)) {
    const group = `${draft.kind}:${draft.dueDate}`;
    const current = latest.get(group);
    if (!current || (draft.thresholdDays ?? 0) < (current.thresholdDays ?? 0))
      latest.set(group, draft);
  }
  // A batch snoozed past the fire date is already left out, so snoozed batches do not show here.
  const thresholds = [...latest.values()];
  const kit = kitDraft(input);
  return finish([
    ...thresholds,
    ...snoozeDrafts(input, due),
    ...(kit && due(kit.fireAtLocal, kit.dueDate) ? [kit] : []),
  ]);
}

/**
 * §10.3.2: the reminders handed to the OS. The kit review is always kept; then the soonest.
 * `plan` must be in plan order.
 */
export function selectForBudget(
  plan: readonly PlannedReminderDraft[],
  budget = NOTIFICATION_BUDGET,
): { selected: PlannedReminderDraft[]; truncated: boolean } {
  const kit = plan.find((d) => d.kind === 'kitReview');
  const rest = plan.filter((d) => d !== kit);
  const selected = kit ? [kit, ...rest.slice(0, budget - 1)] : rest.slice(0, budget);
  return { selected, truncated: plan.length > budget };
}

/** Position of a threshold (first / second / last), which picks the title verb (§10.3.1 rule 3). */
export function thresholdPosition(
  thresholds: Settings['alertThresholds'],
  days: number | null,
): 'first' | 'second' | 'last' {
  const index = thresholds.findIndex((t) => t.days === days);
  return index === 0 ? 'first' : index === 1 ? 'second' : 'last';
}
