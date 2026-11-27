// SPDX-License-Identifier: GPL-3.0-only
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
// Kit review (docs/architecture.md 4.11, 19 T13; artboard Kit-Review). Opening the screen starts the
// review in progress (check ids frozen, 4.11) or resumes it; every tick and the note are written as
// they change ("Saved as you go"), so leaving the screen loses nothing. Marking it done sets
// `completedOn` and reconciles the notifications. Works with no network: nothing here fetches.
import { IonContent, IonFooter, IonHeader, IonPage, IonToolbar } from '@ionic/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { allChecksDone, buildCheckIds, nextReviewDate, reviewProgress } from '../../../domain/kitReview';
import { bagUnit, computeBagReadiness, liveBags } from '../../../domain/bag';
import { getPreset } from '../../../presets';
import { coverInUnit, targetInUnit } from '../../components/bagText';
import { essentialsPath, ROUTES } from '../../../routes';
import type { Id, KitReview } from '../../../domain/types';
import i18n from '../../../i18n';
import { formatDate, formatList } from '../../../i18n/format';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { Meter } from '../../components/Meter';
import { useInventory } from '../../hooks/useInventory';
import { useCurrentKitReview, useLastCompletedKitReview } from '../../hooks/useKitReview';
import { useRepositories } from '../../hooks/useOperations';
import { useDueList, useEssentials } from '../../hooks/useReadiness';
import { useReconcile } from '../../hooks/useReconcile';
import { useToday } from '../../hooks/useToday';
import { displayName } from '../inventory/names';
import {
  buildFacts,
  checkRoute,
  minutesLeft,
  nextAfterDone,
  progressFraction,
  sections,
  type Check,
  type KitFacts,
} from './model';
import './kitReview.css';

const NOTE_DELAY_MS = 600;
const MAX_NAMES = 3;

export interface KitReviewScreenProps {
  /** Leaves the screen: back to where the review was opened from. */
  onClose(): void;
  /** Opens the list a check leads to (an Inventory or Expiring route). */
  onOpen(route: string): void;
}

const Tick = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

const Chevron = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export function KitReviewScreen({ onClose, onOpen }: KitReviewScreenProps) {
  const { t } = useTranslation('kitReview');
  const { t: tp } = useTranslation('presets');
  const { kitReviews } = useRepositories();
  const reconcile = useReconcile();
  const today = useToday();
  const inventory = useInventory();
  const due = useDueList();
  const essentials = useEssentials();
  const current = useCurrentKitReview();
  const last = useLastCompletedKitReview();

  // Go-bag G 7.2 rule 2: a bag's `loc:` row reads "Kit 3 of 11 · 8 of 72 hours · 1 to rotate" and
  // opens the bag's Dashboard view.
  const bagLines = useMemo(() => {
    const lines = new Map<Id, string>();
    if (!inventory || !due) return lines;
    const kit = getPreset(inventory.settings.countryPresetId).kit;
    for (const bag of liveBags(inventory.locations)) {
      const r = computeBagReadiness(bag, { ...inventory, kit, today });
      const unit = bagUnit(r.targetHours);
      const covered = coverInUnit(r.coverHours, unit);
      const target = targetInUnit(r.targetHours, unit);
      const ofTarget = unit === 'days' ? t('check.bag.days', { covered, target }) : t('check.bag.hours', { covered, target });
      const count = due.entries.filter(
        (e) => e.batch.locationId === bag.id && (e.info.bucket === 'expired' || e.info.bucket === 'd7' || e.info.bucket === 'd30'),
      ).length;
      lines.set(
        bag.id,
        r.kit
          ? t('check.bag.sub', { met: r.kit.met, total: r.kit.total, covered: ofTarget, count })
          : t('check.bag.subNoKit', { covered: ofTarget, count }),
      );
    }
    return lines;
  }, [inventory, due, today, t]);

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Starting: no review in progress and none finished today (then the done state shows instead).
  const starting = useRef(false);
  // Set when this screen completes the review: the live queries deliver "no review in progress" a
  // moment before "completed today", and a new review must not start in between.
  const finishing = useRef(false);
  const justDone = last != null && last.completedOn === today;
  useEffect(() => {
    if (!inventory || current !== null || last === undefined || justDone || finishing.current || starting.current) return;
    starting.current = true;
    const productById = new Map(inventory.products.map((p) => [p.id, p]));
    const hasWater = inventory.batches.some(
      (b) => b.quantity >= 1 && productById.get(b.productId)?.kind === 'waterContainer',
    );
    void kitReviews
      .start(buildCheckIds(inventory.locations, hasWater), today)
      .catch(() => setFailed(true))
      .finally(() => {
        starting.current = false;
      });
  }, [inventory, current, last, justDone, kitReviews, today]);

  // The note: the field keeps its own text; it is written shortly after typing stops, on blur, on
  // leaving and before the review is marked done.
  const noteOf = useRef<{ id: Id; text: string; saved: string | null; dirty: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushNote = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const pending = noteOf.current;
    if (!pending?.dirty) return;
    pending.dirty = false;
    const next = pending.text.trim() === '' ? null : pending.text;
    if (next === pending.saved) return;
    pending.saved = next;
    await kitReviews.update(pending.id, { note: next });
  }, [kitReviews]);
  useEffect(() => {
    if (current && noteOf.current?.id !== current.id) {
      noteOf.current = { id: current.id, text: current.note ?? '', saved: current.note, dirty: false };
      setNote(current.note ?? '');
    }
  }, [current]);
  useEffect(
    () => () => {
      void flushNote().catch(() => undefined);
    },
    [flushNote],
  );

  const facts = useMemo(
    () =>
      inventory && due && essentials
        ? buildFacts({ ...inventory, due, essentials })
        : undefined,
    [inventory, due, essentials],
  );

  const onTick = (review: KitReview, id: string) => {
    setFailed(false);
    kitReviews.setCheck(review.id, id, review.done[id] === undefined).catch(() => setFailed(true));
  };

  const onMarkDone = async (review: KitReview) => {
    setBusy(true);
    setFailed(false);
    try {
      await flushNote();
      finishing.current = true;
      await kitReviews.complete(review.id, today);
      await reconcile('kitReview');
    } catch {
      finishing.current = false;
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const showChecklist = current != null && inventory && facts;

  return (
    <IonPage data-testid="page-kit-review" className="mp-kr-page">
      <IonHeader className="ion-no-border" translucent={false}>
        <IonToolbar className="mp-kr-toolbar">
          <button
            slot="start"
            type="button"
            className="mp-kr-close"
            data-testid="kit-review-close"
            onClick={onClose}
          >
            {t('close')}
          </button>
          {showChecklist && (
            <span slot="end" className="mp-kr-saved" data-testid="kit-review-saved">
              {t('saved')}
            </span>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent className="mp-kr-content">
        {showChecklist && (
          <Checklist
            review={current}
            facts={facts}
            note={note}
            failed={failed}
            interval={inventory.settings.kitReviewIntervalMonths}
            locationIds={new Set(inventory.locations.map((l) => l.id))}
            bagLine={(id) => bagLines.get(id) ?? null}
            locationName={(id) => {
              const location = inventory.locations.find((l) => l.id === id);
              return location ? displayName('locations', location) : null;
            }}
            essentialLabel={(key) => tp(key as 'essentials.water.label')}
            onTick={(id) => onTick(current, id)}
            onOpen={onOpen}
            onNote={(text) => {
              setNote(text);
              if (noteOf.current) {
                noteOf.current.text = text;
                noteOf.current.dirty = true;
                clearTimeout(timer.current);
                timer.current = setTimeout(() => void flushNote().catch(() => setFailed(true)), NOTE_DELAY_MS);
              }
            }}
            onNoteBlur={() => void flushNote().catch(() => setFailed(true))}
          />
        )}
        {current === null && justDone && inventory && last && (
          <DoneView
            completedOn={last.completedOn as string}
            nextOn={nextReviewDate([last], null, inventory.settings.kitReviewIntervalMonths)}
            onClose={onClose}
          />
        )}
      </IonContent>
      {showChecklist && (
        <IonFooter className="ion-no-border mp-kr-footer">
          <div className="mp-kr-bar">
            <p className="mp-kr-bar__next" data-testid="kit-review-next">
              {t('footer.next', {
                date: formatDate(nextAfterDone(today, inventory.settings)),
              })}
            </p>
            <button
              type="button"
              className="mp-kr-btn"
              data-testid="kit-review-done"
              disabled={busy}
              onClick={() => void onMarkDone(current)}
            >
              {t('footer.markDone')}
            </button>
          </div>
        </IonFooter>
      )}
    </IonPage>
  );
}

interface ChecklistProps {
  review: KitReview;
  facts: KitFacts;
  note: string;
  failed: boolean;
  interval: number;
  locationIds: ReadonlySet<Id>;
  /** Go-bag G 7.2: the sub-line of a bag's check; `null` for a plain location. */
  bagLine(id: Id): string | null;
  locationName(id: Id): string | null;
  essentialLabel(labelKey: string): string;
  onTick(checkId: string): void;
  onOpen(route: string): void;
  onNote(text: string): void;
  onNoteBlur(): void;
}

function Checklist(props: ChecklistProps) {
  const { review, facts } = props;
  const { t } = useTranslation('kitReview');
  const progress = reviewProgress(review);
  const left = minutesLeft(progress.done, progress.total);
  const everything = allChecksDone(review);

  const detail = (check: Check, done: boolean): { title: string; detail: string | null } => {
    switch (check.kind) {
      case 'loc': {
        const name = props.locationName(check.locationId);
        if (name === null) return { title: t('check.loc.removed'), detail: null };
        const bag = props.bagLine(check.locationId);
        if (bag !== null) return { title: name, detail: bag };
        const count = facts.batchesByLocation.get(check.locationId) ?? 0;
        return {
          title: name,
          detail:
            count === 0
              ? t('check.loc.empty')
              : t(done ? 'check.loc.confirmed' : 'check.loc.toCheck', { count }),
        };
      }
      case 'dates': {
        const parts: string[] = [];
        if (facts.dates.expired > 0) parts.push(t('check.dates.expired', { count: facts.dates.expired }));
        if (facts.dates.soon > 0)
          parts.push(t('check.dates.within', { count: facts.dates.soon, days: facts.dates.soonDays }));
        if (facts.dates.later > 0)
          parts.push(t('check.dates.within', { count: facts.dates.later, days: facts.dates.laterDays }));
        return {
          title: t('check.dates.title'),
          detail: parts.length > 0 ? parts.join(' · ') : t('check.dates.none', { days: facts.dates.laterDays }),
        };
      }
      case 'waterRefill': {
        const water = facts.water;
        return {
          title: t('check.waterRefill.title'),
          detail:
            water === null
              ? null
              : water.filledOn !== null && water.dueOn !== null
                ? t('check.waterRefill.detail', {
                    count: water.count,
                    filled: formatDate(water.filledOn),
                    due: formatDate(water.dueOn),
                  })
                : t('check.waterRefill.detailCount', { count: water.count }),
        };
      }
      case 'lightPower': {
        const names = facts.lightPower
          .slice(0, MAX_NAMES)
          .map((p) => (p.quantity > 1 ? `${p.name} (${p.quantity})` : p.name));
        return {
          title: t('check.lightPower.title'),
          detail: names.length > 0 ? t('check.lightPower.detail', { items: formatList(names, 'enumeration') }) : t('check.lightPower.hint'),
        };
      }
      case 'essentials': {
        const { met, total, missing } = facts.essentials;
        // Lower case, as the artboard prints them in the middle of a sentence.
        const labels = missing.map((m) => props.essentialLabel(m.item.labelKey).toLocaleLowerCase(i18n.language));
        const shown = formatList(labels.slice(0, 2), 'enumeration');
        const items = labels.length > 2 ? t('check.essentials.more', { items: shown, count: labels.length - 2 }) : shown;
        return {
          title: t('check.essentials.title'),
          detail: labels.length > 0 ? t('check.essentials.missing', { met, total, items }) : t('check.essentials.detail', { met, total }),
        };
      }
    }
  };

  const groupTitle = { places: t('sections.places'), dates: t('sections.dates'), supplies: t('sections.supplies') };
  const startedOn = formatDate(review.startedOn);

  return (
    <div className="mp-kr" data-testid="kit-review">
      <div className="mp-kr-head">
        <h1 className="mp-kr-title">{t('title')}</h1>
        <p className="mp-kr-sub mp-kr-num" data-testid="kit-review-subtitle">
          {t('subtitle', { months: props.interval, date: startedOn })}
        </p>
      </div>

      <section className="mp-kr-grp mp-kr-progress" aria-label={t('title')}>
        <ImageSlot id="clipboard" size="tile" photo="firstAidKit" />
        <div className="mp-kr-progress__body">
          <div className="mp-kr-progress__line">
            <span className="mp-kr-num mp-kr-progress__text" data-testid="kit-review-progress">
              {t('progress.done', { done: progress.done, total: progress.total })}
            </span>
          </div>
          {!everything && (
            <span className="mp-kr-d" data-testid="kit-review-minutes">
              {t('progress.minutesLeft', { minutes: left })}
            </span>
          )}
          <Meter
            value={progressFraction(progress.done, progress.total)}
            label={t('progress.done', { done: progress.done, total: progress.total })}
          />
        </div>
      </section>

      {sections(review.checkIds).map((section) => (
        <div key={section.id}>
          <h2 className="mp-kr-sec">{groupTitle[section.id]}</h2>
          <div className="mp-kr-grp">
            {section.checks.map((check) => {
              const done = review.done[check.id] !== undefined;
              const text = detail(check, done);
              const route =
                check.kind === 'loc' && props.bagLine(check.locationId) !== null
                  ? `${ROUTES.dashboard}?scope=bag:${encodeURIComponent(check.locationId)}`
                  : checkRoute(check, facts, props.locationIds);
              const body = (
                <>
                  <span className="mp-kr-g">
                    <span className="mp-kr-t">{text.title}</span>
                    {text.detail !== null && <span className="mp-kr-d mp-kr-num">{text.detail}</span>}
                  </span>
                  {route !== null && (
                    <span className="mp-kr-ch">
                      <Chevron />
                    </span>
                  )}
                </>
              );
              return (
                <div className="mp-kr-row" key={check.id} data-testid="kit-check" data-check={check.id} data-done={done}>
                  <button
                    type="button"
                    className={`mp-kr-ck${done ? ' mp-kr-ck--on' : ''}`}
                    aria-pressed={done}
                    aria-label={t(done ? 'check.checked' : 'check.notChecked', { title: text.title })}
                    data-testid="kit-check-tick"
                    onClick={() => props.onTick(check.id)}
                  >
                    <span>{done && <Tick />}</span>
                  </button>
                  {route !== null ? (
                    <button
                      type="button"
                      className="mp-kr-go"
                      data-testid="kit-check-open"
                      data-route={route}
                      onClick={() => props.onOpen(route)}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="mp-kr-go mp-kr-go--static">{body}</div>
                  )}
                  {/* add-essentials.md E 3 entry 5: the picker, beside the row (never inside its button). */}
                  {check.kind === 'essentials' && facts.essentials.met < facts.essentials.total && (
                    <a
                      className="mp-kr-add"
                      href={essentialsPath()}
                      data-testid="kit-review-add-essentials"
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        props.onOpen(essentialsPath());
                      }}
                    >
                      {t('check.essentials.add')}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <h2 className="mp-kr-sec">{t('sections.note')}</h2>
      <div className="mp-kr-grp mp-kr-notebox">
        <label htmlFor="kit-review-note" className="mp-kr-sr">
          {t('note.label')}
        </label>
        <input
          id="kit-review-note"
          className="mp-kr-input"
          type="text"
          value={props.note}
          placeholder={t('note.placeholder')}
          data-testid="kit-review-note"
          onChange={(e) => props.onNote(e.target.value)}
          onBlur={props.onNoteBlur}
        />
      </div>
      {props.failed && (
        <p className="mp-kr-error" role="alert" data-testid="kit-review-error">
          {t('error.save')}
        </p>
      )}
    </div>
  );
}

function DoneView({
  completedOn,
  nextOn,
  onClose,
}: {
  completedOn: string;
  nextOn: string | null;
  onClose(): void;
}) {
  const { t } = useTranslation('kitReview');
  return (
    <div className="mp-kr mp-kr-donepage" data-testid="kit-review-complete">
      <div className="mp-kr-doneicon" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </div>
      <h1 className="mp-kr-title">{t('done.title')}</h1>
      <p className="mp-kr-sub mp-kr-num">{t('done.completed', { date: formatDate(completedOn) })}</p>
      {nextOn !== null && (
        <p className="mp-kr-sub mp-kr-num" data-testid="kit-review-next-date">
          {t('done.next', { date: formatDate(nextOn) })}
        </p>
      )}
      <button type="button" className="mp-kr-btn mp-kr-btn--wide" data-testid="kit-review-close-done" onClick={onClose}>
        {t('close')}
      </button>
    </div>
  );
}
