// SPDX-License-Identifier: GPL-3.0-only
// The notification scheduler (docs/architecture.md 10.3, ADR-0006): plan, then reconcile.
//
//   reconcile(reason):
//     permission = backend.checkPermission()              (stored as lastKnownPermission)
//     plan       = planReminders(data)                    (domain/reminders.ts, pure)
//     system mode (native, granted, remindersEnabled):
//       wanted = selectForBudget(plan)                    (kit review + the soonest, at most 60)
//       cancel pending ids not wanted; schedule wanted ids not pending or whose text or instant
//       changed; everything, when the device time zone or UTC offset changed (M1)
//       store wanted as 'scheduled'
//     in-app mode (PWA, denied, not allowed yet, switched off):
//       cancel everything pending; store plan + the reminders due now as 'inApp'
//     dismissed rows are kept (until their due date is 30 days old); nothing else survives
//
// Calls are serialised: a reconcile requested while one runs marks it dirty, and it runs once more
// afterwards. Nothing here throws to the caller: a failure is retried by the next reconcile, which
// diffs against what the OS really has pending.
import {
  kitReviewsRepository,
  metaRepository,
  remindersRepository,
  settingsRepository,
} from '../../data/repositories';
import { inventorySnapshot, type InventorySnapshot } from '../../data/queries';
import type { Clock } from '../../data/clock';
import { DEFAULT_NOTIFICATION_STATE } from '../../data/seed';
import { addDays, formatLocalDate } from '../../domain/dates';
import { nextReviewDate } from '../../domain/kitReview';
import {
  IN_APP_WINDOW_DAYS,
  NOTIFICATION_BUDGET,
  assignIds,
  dueReminders,
  fnv1a32,
  planReminders,
  selectForBudget,
  type PlannedReminderDraft,
} from '../../domain/reminders';
import type {
  LocalDate,
  NotificationPermission,
  NotificationState,
  PlannedReminder,
} from '../../domain/types';
import { liveBags } from '../../domain/bag';
import { inventoryItemPath, ROUTES } from '../../routes';
import { loadNotificationText, reminderText, type TextContext } from './text';
import type {
  NotificationBackend,
  NotificationScheduler,
  ReconcileReason,
  ScheduledItem,
} from './types';

/** Local wall-clock helpers; tests inject fixed ones. */
export interface LocalTime {
  /** `YYYY-MM-DDTHH:mm` now, in the device's zone. */
  nowLocal(): string;
  /** The device-local date of an instant. */
  localDateOf(instant: string): LocalDate;
  /** The Date of a local wall-clock `YYYY-MM-DDTHH:mm`. */
  toDate(local: string): Date;
  /**
   * The device's time zone and current UTC offset, e.g. `Europe/Lisbon|0`. When it differs from
   * the one the pending notifications were scheduled in, everything is rescheduled (M1).
   */
  zone?(): string;
}

/** `<IANA zone>|<UTC offset in minutes>` of the device now. */
export function deviceZone(): string {
  let name = '';
  try {
    name = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* no Intl zone data: the offset alone still detects a move */
  }
  return `${name}|${new Date().getTimezoneOffset()}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const deviceLocalTime: LocalTime = {
  nowLocal() {
    const d = new Date();
    return `${formatLocalDate(d.getFullYear(), d.getMonth() + 1, d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  localDateOf(instant) {
    const d = new Date(instant);
    return formatLocalDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  },
  toDate(local) {
    const [date = '', time = '00:00'] = local.split('T');
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const [hh, mm] = time.split(':').map(Number) as [number, number];
    return new Date(y, m - 1, d, hh, mm, 0, 0);
  },
  zone: deviceZone,
};

export interface SchedulerOptions {
  backend: NotificationBackend;
  clock: Clock;
  time?: LocalTime;
  /** Default 2000 ms (§10.3.4: data changes are debounced 2 s). */
  debounceMs?: number;
}

/** §10.3.1 rule 4: where a tap goes. */
export function routeOf(
  draft: PlannedReminderDraft,
  snapshot: Pick<InventorySnapshot, 'batches'> & Partial<Pick<InventorySnapshot, 'locations'>>,
): string {
  if (draft.kind === 'kitReview') return ROUTES.kitReview;
  if (draft.kind === 'snooze') {
    const batch = snapshot.batches.find((b) => b.id === draft.batchIds[0]);
    if (batch) return inventoryItemPath(batch.productId);
  }
  // Go-bag G 7.1 rule 5: a reminder whose batches are all in one bag opens Expiring on that bag.
  const bags = new Set(liveBags(snapshot.locations ?? []).map((b) => b.id));
  const places = new Set(
    draft.batchIds.flatMap((id) => {
      const b = snapshot.batches.find((x) => x.id === id);
      return b ? [b.locationId] : [];
    }),
  );
  const [only] = [...places];
  if (places.size === 1 && only !== undefined && bags.has(only)) return `${ROUTES.expiring}?scope=bag:${only}`;
  return ROUTES.expiring;
}

// The absolute instant is part of the hash: the same `fireAtLocal` in another zone (or with other
// offset rules) is another notification and must be rescheduled (M1).
const hashOf = (title: string, body: string, fireAtLocal: string, at: Date, route: string) =>
  fnv1a32(`${title}\n${body}\n${fireAtLocal}\n${at.getTime()}\n${route}`)
    .toString(16)
    .padStart(8, '0');

interface Built {
  draft: PlannedReminderDraft;
  row: Omit<PlannedReminder, 'state'>;
  item: ScheduledItem;
}

export function createNotificationScheduler(options: SchedulerOptions): NotificationScheduler {
  const { backend, clock } = options;
  const time = options.time ?? deviceLocalTime;
  const debounceMs = options.debounceMs ?? 2000;

  let running: Promise<void> | null = null;
  let dirty = false;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let debounced: { promise: Promise<void>; resolve: () => void } | null = null;
  const openListeners = new Set<(route: string) => void>();
  let pendingOpen: string | null = null;

  backend.onAction((extra) => {
    if (openListeners.size === 0) pendingOpen = extra.route;
    else openListeners.forEach((cb) => cb(extra.route));
  });

  async function readState(): Promise<NotificationState> {
    return { ...DEFAULT_NOTIFICATION_STATE, ...(await metaRepository.get('notificationState')) };
  }

  async function writeState(patch: Partial<NotificationState>): Promise<void> {
    await metaRepository.set('notificationState', { ...(await readState()), ...patch });
  }

  async function checkPermission(): Promise<NotificationPermission> {
    if (!backend.supportsSystemNotifications) return 'unsupported';
    try {
      return await backend.checkPermission();
    } catch {
      return 'prompt';
    }
  }

  async function planInput(snapshot: InventorySnapshot) {
    const { settings } = snapshot;
    const reviews = await kitReviewsRepository.list();
    const onboardedOn =
      settings.onboardingCompletedAt === null
        ? null
        : time.localDateOf(settings.onboardingCompletedAt);
    // No kit review before onboarding has finished: the anchor does not exist yet.
    const nextKitReviewOn =
      onboardedOn === null
        ? null
        : nextReviewDate(reviews, onboardedOn, settings.kitReviewIntervalMonths);
    return {
      today: clock.today(),
      nowLocal: time.nowLocal(),
      settings,
      batches: snapshot.batches,
      products: snapshot.products,
      locations: snapshot.locations,
      nextKitReviewOn,
    };
  }

  function build(
    drafts: readonly PlannedReminderDraft[],
    snapshot: InventorySnapshot,
    ids: ReadonlyMap<string, number>,
  ): Built[] {
    const ctx: TextContext = {
      language: snapshot.settings.language,
      settings: snapshot.settings,
      products: snapshot.products,
      batches: snapshot.batches,
      locations: snapshot.locations,
    };
    return drafts.map((draft) => {
      const { title, body } = reminderText(draft, ctx);
      const route = routeOf(draft, snapshot);
      const id = ids.get(draft.key) ?? 1;
      const at = time.toDate(draft.fireAtLocal);
      return {
        draft,
        row: {
          ...draft,
          notificationId: id,
          contentHash: hashOf(title, body, draft.fireAtLocal, at, route),
        },
        item: {
          id,
          title,
          body,
          at,
          extra: { key: draft.key, route },
        },
      };
    });
  }

  async function cancelPending(): Promise<void> {
    if (!backend.supportsSystemNotifications) return;
    try {
      const pending = await backend.getPending();
      if (pending.length > 0) await backend.cancel(pending.map((p) => p.id));
    } catch {
      /* nothing pending can be read: nothing to cancel */
    }
  }

  async function runOnce(): Promise<void> {
    await loadNotificationText();
    const permission = await checkPermission();
    const snapshot = await inventorySnapshot();
    const input = await planInput(snapshot);
    const plan = planReminders(input);
    const stored = await remindersRepository.list();
    const storedByKey = new Map(stored.map((r) => [r.key, r]));
    const zone = time.zone?.() ?? null;
    // The device moved to another zone (or offset) since the last reconcile: reschedule everything.
    const zoneChanged = zone !== null && ((await readState()).scheduledZone ?? null) !== zone;
    const system =
      backend.supportsSystemNotifications &&
      permission === 'granted' &&
      snapshot.settings.remindersEnabled;

    let rows: PlannedReminder[];
    let truncated = false;
    if (system) {
      const selection = selectForBudget(plan, NOTIFICATION_BUDGET);
      truncated = selection.truncated;
      const ids = assignIds(
        selection.selected.map((d) => d.key),
        new Map(stored.map((r) => [r.key, r.notificationId])),
      );
      const wanted = build(selection.selected, snapshot, ids);
      const pending = new Set((await backend.getPending()).map((p) => p.id));
      const wantedIds = new Set(wanted.map((w) => w.item.id));
      const stale = [...pending].filter((id) => !wantedIds.has(id));
      if (stale.length > 0) await backend.cancel(stale);
      const changed = wanted.filter((w) => {
        const before = storedByKey.get(w.draft.key);
        return (
          zoneChanged ||
          !pending.has(w.item.id) ||
          before === undefined ||
          before.state !== 'scheduled' ||
          before.contentHash !== w.row.contentHash ||
          before.notificationId !== w.item.id
        );
      });
      // Rows are stored only for what reached the OS: a failed schedule is retried next time.
      const failed = new Set<string>();
      if (changed.length > 0) {
        try {
          await backend.schedule(changed.map((w) => w.item));
        } catch {
          for (const w of changed) failed.add(w.draft.key);
        }
      }
      rows = wanted
        .filter((w) => !failed.has(w.draft.key))
        .map((w) => ({ ...w.row, state: 'scheduled' as const }));
    } else {
      await cancelPending();
      const due = dueReminders(input);
      const dueKeys = new Set(due.map((d) => d.key));
      const all = [...due, ...plan.filter((d) => !dueKeys.has(d.key))];
      const ids = assignIds(
        all.map((d) => d.key),
        new Map(stored.map((r) => [r.key, r.notificationId])),
      );
      rows = build(all, snapshot, ids).map((b) => ({ ...b.row, state: 'inApp' as const }));
    }

    // Dismissed rows are kept, so a dismissed in-app reminder does not come back.
    const oldest = addDays(input.today, -IN_APP_WINDOW_DAYS);
    const keys = new Set(rows.map((r) => r.key));
    const dismissed = stored.filter((r) => r.state === 'dismissed' && r.dueDate >= oldest);
    const final = [
      ...rows.map((r) =>
        storedByKey.get(r.key)?.state === 'dismissed' ? { ...r, state: 'dismissed' as const } : r,
      ),
      ...dismissed.filter((r) => !keys.has(r.key)),
    ];
    await remindersRepository.replaceAll(final);
    await writeState({
      lastReconciledAt: clock.now(),
      lastKnownPermission: permission,
      truncated,
      scheduledZone: zone,
    });
  }

  function reconcile(reason: ReconcileReason): Promise<void> {
    void reason;
    if (running) {
      dirty = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          dirty = false;
          try {
            await runOnce();
          } catch {
            /* retried by the next trigger (resume, data change, midnight) */
          }
        } while (dirty);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  return {
    reconcile,
    reconcileSoon(reason, delayMs = debounceMs) {
      if (debounce) clearTimeout(debounce);
      if (!debounced) {
        let resolve: () => void = () => undefined;
        const promise = new Promise<void>((r) => {
          resolve = r;
        });
        debounced = { promise, resolve };
      }
      const waiting = debounced;
      debounce = setTimeout(() => {
        debounce = null;
        debounced = null;
        void reconcile(reason).then(waiting.resolve);
      }, delayMs);
      return waiting.promise;
    },
    cancelPending() {
      if (debounce) clearTimeout(debounce);
      debounce = null;
      // Whoever waits for it is not left hanging: nothing more will run for it.
      debounced?.resolve();
      debounced = null;
    },
    async whenIdle() {
      while (running || debounced) {
        if (debounced) await debounced.promise;
        if (running) await running;
      }
    },
    getPermission: checkPermission,
    async enableReminders() {
      if (!backend.supportsSystemNotifications) return 'unsupported';
      let permission: NotificationPermission;
      try {
        permission = await backend.requestPermission();
      } catch {
        permission = await checkPermission();
      }
      if (permission === 'granted') await settingsRepository.update({ remindersEnabled: true });
      await reconcile('permissionChange');
      return permission;
    },
    async disableReminders() {
      await settingsRepository.update({ remindersEnabled: false });
      await reconcile('settingsChange');
    },
    async dueInApp() {
      // Dexie reads only, so a live query over this re-runs when the rows change.
      const rows = await remindersRepository.list();
      const now = time.nowLocal();
      const oldest = addDays(now.slice(0, 10), -IN_APP_WINDOW_DAYS);
      return rows
        .filter((r) => r.state === 'inApp' && r.fireAtLocal <= now && r.dueDate >= oldest)
        .sort((a, b) =>
          a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.key < b.key ? -1 : 1,
        );
    },
    async dismissInApp(key) {
      const row = await remindersRepository.get(key);
      if (row) await remindersRepository.put({ ...row, state: 'dismissed' });
    },
    async shouldShowPrePermission() {
      if (!backend.supportsSystemNotifications) return false;
      const state = await readState();
      if (state.prePermissionShownAt !== null) return false;
      const permission = await checkPermission();
      if (permission === 'prompt') return true;
      if (permission !== 'granted') return false;
      return !(await settingsRepository.get()).remindersEnabled;
    },
    async markPrePermissionShown(answer) {
      await writeState({ prePermissionShownAt: clock.now(), prePermissionAnswer: answer });
    },
    async previewFor(batchId) {
      await loadNotificationText();
      const snapshot = await inventorySnapshot();
      const input = await planInput(snapshot);
      // Every threshold of this batch, passed or not: the sheet shows an example.
      const drafts = planReminders({
        ...input,
        nowLocal: '0000-00-00T00:00',
        nextKitReviewOn: null,
      })
        .filter((d) => d.kind !== 'snooze' && d.batchIds.includes(batchId))
        .map((d) => ({ ...d, batchIds: [batchId] }));
      const second = snapshot.settings.alertThresholds[1].days;
      const draft = drafts.find((d) => d.thresholdDays === second) ?? drafts[0];
      if (!draft) return null;
      const [built] = build([draft], snapshot, new Map([[draft.key, 1]]));
      return built ? { title: built.item.title, body: built.item.body } : null;
    },
    async cancelAll() {
      // A reconcile already running could schedule again after this: let it finish first.
      while (running) await running;
      if (backend.supportsSystemNotifications) {
        // Delete all data (E19, M4): nothing pending and nothing in the tray may outlive the data.
        // Failures are not swallowed here: the caller reports them and offers a retry.
        const pending = await backend.getPending();
        if (pending.length > 0) await backend.cancel(pending.map((p) => p.id));
        if ((await backend.getPending()).length > 0) throw new Error('Notifications are still pending');
        await backend.clearDelivered();
      }
      await remindersRepository.replaceAll([]);
    },
    onOpen(cb) {
      openListeners.add(cb);
      if (pendingOpen !== null) {
        const route = pendingOpen;
        pendingOpen = null;
        cb(route);
      }
      return () => {
        openListeners.delete(cb);
      };
    },
  };
}
