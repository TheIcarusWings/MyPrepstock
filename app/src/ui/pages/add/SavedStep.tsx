// SPDX-License-Identifier: GPL-3.0-only
// The Saved screen (docs/architecture.md 9.7, 8.6, 8.7, 8.8, 8.10; artboards Add-7-Saved and
// Add-7-Saved-Android): the product line, the batch line (merge or new batch), the cover line, the
// usual-place question, a collapsed "Add details", and the pinned "Scan next" and "Done".
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AddFlowState,
  AddResult,
  Category,
  LiveBag,
  Location,
  Readiness,
  Settings,
} from '../../../domain/types';
import { refillBy } from '../../../domain/water';
import { bagUnit } from '../../../domain/bag';
import { Icon } from '../../components/Icon';
import {
  formatDate,
  formatDays,
  formatKcal,
  formatNumber,
  formatQuantity,
  formatVolume,
} from '../../../i18n/format';
import type { ProductWithBatches } from '../../hooks/useProduct';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { productIllustration } from '../../illustrations/registry';
import { locationName, unitName } from '../item/format';
import { DetailsPanel } from './DetailsPanel';
import { batchDateLabel, litres } from './format';

export interface SavedStepProps {
  state: AddFlowState;
  result: AddResult;
  product: ProductWithBatches | null | undefined;
  locations: readonly Location[];
  category: Category | undefined;
  settings: Settings;
  readiness: Readiness | undefined;
  today: string;
  onUsual: (answer: 'yes' | 'notNow') => void;
  /** "Scan next", or "Scan next into Go-bag" (keeps the bag: go-bag G 8.5 rule 3). */
  onScanNext: (locationId?: string) => void;
  onDone: () => void;
  /** add-essentials.md E 7.4: the add was for a checklist line. */
  essential?: SavedEssential | null;
  /**
   * docs/design/shopping-list.md SL 8 (artboard 138): the add was for a shopping line. Its notice
   * ("Off your shopping list…") shows under the name, and its buttons replace Scan next and Done.
   */
  shopping?: { notice: ReactNode; actions: ReactNode } | undefined;
}

/** What Saved says about the checklist line an add was for (E 7.4, artboard 85). */
export interface SavedEssential {
  label: string;
  /** The bag whose kit list the line is on; `null` for the home checklist. */
  bag: LiveBag | null;
  /** Lines met before and after the save, of `total`. */
  before: number;
  after: number;
  total: number;
  have: number;
  needed: number;
  /** The line is met. */
  done: boolean;
  /** A scanned product that already counts for another line keeps it: that line's label. */
  other: string | null;
  /** "Next on the list"; `null` when no other line is unmet. */
  next: { id: string; label: string } | null;
  onAnother?: (() => void) | undefined;
  onNext?: ((id: string) => void) | undefined;
}

const kcalText = formatKcal;

export function SavedStep(props: SavedStepProps) {
  const { state, result, product, locations, category, settings, readiness, today } = props;
  const { t } = useTranslation('add');
  const data = product?.product;
  const batch = product?.batches.find((b) => b.id === result.batchId);
  const chosen = locations.find((l) => l.id === state.locationId);
  const usual = locations.find((l) => l.id === state.usualLocationId);
  const chosenName = chosen ? locationName(chosen) : '';
  const name = data?.name ?? state.name;
  const water = data?.kind === 'waterContainer';

  /* row 1: what was added */
  let line = '';
  if (data && batch) {
    if (water && batch.filledOn) {
      line = t('saved.line.water', {
        count: state.quantity,
        size: litres(data.volumeMl ?? state.containerMl),
        when: t('saved.when.filled', {
          date: formatDate(batch.filledOn),
          refill: formatDate(refillBy(batch.filledOn, settings.waterRotationMonths)),
        }),
      });
    } else {
      line = t('saved.line.dated', {
        quantity: formatQuantity(state.quantity, data.unit, data.unitLabel),
        location: chosenName,
        when: batch.expiryDate
          ? t('saved.when.expires', { date: formatDate(batch.expiryDate) })
          : t('saved.when.none'),
      });
    }
  }

  /* row 2: merge or new batch */
  let batchLine = '';
  let batchSub = '';
  if (data && batch) {
    if (result.merge.action === 'merge') {
      batchLine = t('saved.batch.merged', {
        location: chosenName,
        date: batchDateLabel(batch, today),
        before: result.merge.quantityBefore,
        after: result.merge.quantityAfter,
        unit: unitName(data, result.merge.quantityAfter),
      });
      batchSub = t(water ? 'saved.sub.mergedFilled' : 'saved.sub.merged');
    } else if (result.newProduct) {
      batchLine = t('saved.batch.newProduct');
      batchSub = water
        ? t('saved.sub.water', { location: chosenName })
        : state.kind === 'foundNew'
          ? t('saved.sub.foundNew')
          : state.kind === 'offline'
            ? t('saved.sub.offline')
            : state.kind === 'online'
              ? t('saved.sub.online')
              : t('saved.sub.manual');
    } else {
      batchLine = t('saved.batch.new', { location: chosenName, date: batchDateLabel(batch, today) });
      batchSub = t('saved.sub.newBatch');
    }
  }

  /* row 3: the cover line */
  const cover = result.coverLine;
  let coverLine = '';
  let coverSub = '';
  if (cover.type === 'water' || cover.type === 'food') {
    const amount = (n: number) => (cover.type === 'water' ? formatVolume(n) : kcalText(n));
    coverLine = t(cover.type === 'water' ? 'saved.cover.water' : 'saved.cover.food', {
      before: formatDays(cover.daysBefore ?? 0),
      after: formatDays(cover.daysAfter ?? 0),
    });
    const amounts = t('saved.cover.ofTarget', { stock: amount(cover.stockAfter), target: amount(cover.target) });
    coverSub = cover.met
      ? t('saved.cover.met', {
          amounts,
          days: settings.targetDays,
          resource: t('saved.cover.resource', { resource: cover.type }),
        })
      : t('saved.cover.short', { amounts, short: amount(cover.short) });
  } else if (cover.type === 'notCounted') {
    coverLine = t(cover.role === 'water' ? 'saved.cover.notCountedWater' : 'saved.cover.notCountedFood');
    coverSub =
      cover.role === 'water'
        ? t('saved.cover.notCountedWaterSub')
        : t('saved.cover.notCountedFoodSub', { days: formatDays(readiness?.food.days ?? 0) });
  } else {
    coverLine = t('saved.cover.unchanged');
    coverSub = t('saved.cover.unchangedSub');
  }

  /* go-bag G 8.5 rule 3: saved into a bag */
  const bagCover = result.bagCover ?? null;
  const bagName = chosen ? locationName(chosen) : '';
  let bagLine = '';
  let bagSub = '';
  if (bagCover) {
    const unit = bagUnit(bagCover.targetHours);
    const inUnit = (h: number | null) => (unit === 'days' ? Math.floor((h ?? 0) / 24) : (h ?? 0));
    bagLine = t(unit === 'days' ? 'saved.bag.cover.days' : 'saved.bag.cover.hours', {
      bag: bagName,
      before: formatNumber(inUnit(bagCover.before.coverHours)),
      after: formatNumber(inUnit(bagCover.after.coverHours)),
      target: formatNumber(unit === 'days' ? bagCover.targetHours / 24 : bagCover.targetHours),
    });
    const role = category?.role;
    const parts: string[] = [];
    if (role === 'water' && bagCover.after.waterStock !== bagCover.before.waterStock) {
      parts.push(
        t('saved.bag.water', {
          before: formatVolume(bagCover.before.waterStock),
          after: formatVolume(bagCover.after.waterStock),
          target: formatVolume(bagCover.waterTarget),
          hours: formatNumber(bagCover.after.waterHours ?? 0),
        }),
      );
    } else if (role === 'food' && bagCover.after.foodStock !== bagCover.before.foodStock) {
      parts.push(
        t('saved.bag.food', {
          before: formatNumber(bagCover.before.foodStock),
          after: formatNumber(bagCover.after.foodStock),
          target: formatNumber(bagCover.foodTarget),
          hours: formatNumber(bagCover.after.foodHours ?? 0),
        }),
      );
    }
    const [limit] = bagCover.after.limiting;
    const changed = JSON.stringify(bagCover.after.limiting) !== JSON.stringify(bagCover.before.limiting);
    if (limit !== undefined && bagCover.after.limiting.length === 1 && changed) {
      const name = typeof limit === 'object' ? t('saved.cover.resource', { resource: 'food' }) : t('saved.cover.resource', { resource: limit });
      parts.push(t('saved.bag.limitNow', { name: name.charAt(0).toLocaleUpperCase() + name.slice(1), hours: formatNumber(bagCover.after.coverHours ?? 0) }));
    }
    bagSub = parts.join(' ');
  }
  const homeLine = bagCover && (cover.type === 'water' || cover.type === 'food')
    ? {
        title: t(cover.type === 'water' ? 'saved.home.water' : 'saved.home.food', {
          before: formatDays(cover.daysBefore ?? 0),
          after: formatDays(cover.daysAfter ?? 0),
        }),
        sub: t('saved.home.bagCounts', {
          amounts: t('saved.cover.ofTarget', {
            stock: cover.type === 'water' ? formatVolume(cover.stockAfter) : kcalText(cover.stockAfter),
            target: cover.type === 'water' ? formatVolume(cover.target) : kcalText(cover.target),
          }),
          bag: bagName,
        }),
      }
    : null;

  /* label-check.md §6.1 (artboard 60): one row per date when the add had several. */
  const split = (result.lines ?? []).length > 1 && data ? result.lines : null;
  const splitTotal = split ? split.reduce((n, l) => n + l.quantity, 0) : 0;
  const splitRows =
    split && data
      ? split.map((l) => {
          const date = batchDateLabel(l, today);
          const title = t('saved.split.line', { date, quantity: formatQuantity(l.quantity, data.unit, data.unitLabel) });
          const sub =
            l.merge.action === 'merge'
              ? t('saved.batch.merged', {
                  location: chosenName,
                  date,
                  before: l.merge.quantityBefore,
                  after: l.merge.quantityAfter,
                  unit: unitName(data, l.merge.quantityAfter),
                })
              : t('saved.split.new', { location: chosenName });
          return { id: l.batchId, title, sub };
        })
      : null;

  // The tile behind the tick: the saved product's category illustration, else `clipboard` (§13.3).
  const art = data && category ? productIllustration(data, category) : 'clipboard';

  /* add-essentials.md E 7.4: the checklist row and its buttons */
  const essential = props.essential ?? null;
  const allEssentials = essential !== null && essential.after >= essential.total;
  let essentialTitle = '';
  let essentialSub = '';
  if (essential) {
    essentialTitle = allEssentials
      ? t('saved.essential.allDone', { count: essential.total })
      : essential.other
        ? t('saved.essential.other', { label: essential.other })
        : essential.done
          ? t('saved.essential.done', { label: essential.label })
          : t('saved.essential.partial', {
              label: essential.label,
              have: formatNumber(essential.have),
              needed: formatNumber(essential.needed),
            });
    essentialSub = essential.bag
      ? t('saved.essential.bagCount', {
          kit: locationName(essential.bag),
          before: formatNumber(essential.before),
          after: formatNumber(essential.after),
          total: formatNumber(essential.total),
        })
      : t('saved.essential.count', {
          before: formatNumber(essential.before),
          after: formatNumber(essential.after),
          total: formatNumber(essential.total),
          left: essential.total - essential.after,
        });
  }
  // The cover row stays only when the add changed water or food cover (a barcode scan of food).
  const coverChanged = cover.type === 'water' || cover.type === 'food';
  const showCover = !essential || coverChanged;
  const showBag = bagCover !== null && (!essential || coverChanged);

  const asked = result.askUsualPlace && state.usualAnswer === null;
  const answered = result.askUsualPlace && state.usualAnswer !== null;

  return (
    <div className="mp-add__saved" data-testid="add-saved">
      <div className="mp-add__done">
        <span className="mp-add__art" data-testid="saved-art" data-illustration={art}>
          <ImageSlot id={art} size="tile" decorative photo />
          <span className="mp-add__check" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
        </span>
        <h1>{bagCover ? t('saved.bag.title', { bag: bagName }) : t('saved.title')}</h1>
        {split && data && (
          <p className="mp-add__d mp-add__num" data-testid="saved-split-header">
            {t('saved.splitHeader', {
              quantity: formatQuantity(splitTotal, data.unit, data.unitLabel),
              name,
              count: split.length,
            })}
          </p>
        )}
      </div>
      <div className="mp-add__group mp-add__group--lines">
        {splitRows ? (
          splitRows.map((r) => (
            <div key={r.id} className="mp-add__row mp-add__row--saved-line" data-testid="saved-split-line">
              <span className="mp-add__g">
                <span className="mp-add__t mp-add__t--strong mp-add__num">{r.title}</span>
                <span className="mp-add__d mp-add__num">{r.sub}</span>
              </span>
            </div>
          ))
        ) : (
          <>
        <div className="mp-add__row">
          <span className="mp-add__g">
            <span className="mp-add__t mp-add__t--strong" data-testid="saved-name">
              {name}
            </span>
            <span className="mp-add__d mp-add__num" data-testid="saved-line">
              {line}
            </span>
          </span>
        </div>
        <div className="mp-add__row">
          <span className="mp-add__g">
            <span className="mp-add__t" data-testid="saved-batch">
              {batchLine}
            </span>
            <span className="mp-add__d">{batchSub}</span>
          </span>
        </div>
          </>
        )}
        {showBag && bagCover ? (
          <>
            <div className="mp-add__row" data-testid="saved-bag">
              <span className="mp-add__bagic" aria-hidden="true">
                <Icon name="bag" size={18} />
              </span>
              <span className="mp-add__g">
                <span className="mp-add__t mp-add__num" data-testid="saved-bag-cover">
                  {bagLine}
                </span>
                {bagSub && (
                  <span className="mp-add__d mp-add__num" data-testid="saved-bag-sub">
                    {bagSub}
                  </span>
                )}
              </span>
            </div>
            {homeLine && (
              <div className="mp-add__row" data-testid="saved-home">
                <span className="mp-add__bagic" aria-hidden="true">
                  <Icon name="house" size={18} />
                </span>
                <span className="mp-add__g">
                  <span className="mp-add__t mp-add__num" data-testid="saved-cover">
                    {homeLine.title}
                  </span>
                  <span className="mp-add__d mp-add__num" data-testid="saved-cover-sub">
                    {homeLine.sub}
                  </span>
                </span>
              </div>
            )}
          </>
        ) : showCover ? (
          <div className="mp-add__row">
            <span className="mp-add__g">
              <span className="mp-add__t mp-add__num" data-testid="saved-cover">
                {coverLine}
              </span>
              <span className="mp-add__d mp-add__num" data-testid="saved-cover-sub">
                {coverSub}
              </span>
            </span>
          </div>
        ) : null}
        {essential && (
          <button
            type="button"
            className="mp-add__row mp-add__row--link"
            onClick={essential.onAnother ?? props.onDone}
            data-testid="saved-essential"
          >
            <span className="mp-add__eic" aria-hidden="true">
              <ChecklistGlyph />
            </span>
            <span className="mp-add__g">
              <span className="mp-add__t mp-add__t--strong" data-testid="saved-essential-title">
                {essentialTitle}
              </span>
              <span className="mp-add__d mp-add__num" data-testid="saved-essential-count">
                {essentialSub}
              </span>
            </span>
          </button>
        )}
      </div>
      {asked && (
        <div className="mp-add__group mp-add__group--ask" data-testid="usual-question">
          <span className="mp-add__t mp-add__t--strong">
            {t('saved.usual.question', { location: chosenName, name })}
          </span>
          <div className="mp-add__ask-actions">
            <button type="button" className="mp-add__tx" onClick={() => props.onUsual('yes')} data-testid="usual-yes">
              {t('saved.usual.yes')}
            </button>
            <button type="button" className="mp-add__tx" onClick={() => props.onUsual('notNow')} data-testid="usual-no">
              {t('saved.usual.notNow')}
            </button>
          </div>
        </div>
      )}
      {answered && (
        <p className="mp-add__foot" role="status" data-testid="usual-answer">
          {state.usualAnswer === 'yes'
            ? t('saved.usual.changed', { location: chosenName })
            : t('saved.usual.kept', { location: usual ? locationName(usual) : '' })}
        </p>
      )}
      {props.shopping?.notice}
      {data && <DetailsPanel product={data} batch={batch} category={category} />}
      <div className="mp-add__bar">
        {props.shopping ? (
          props.shopping.actions
        ) : essential ? (
          !allEssentials && (
            <>
              {essential.onAnother && (
                <button type="button" className="mp-add__btn" onClick={essential.onAnother} data-testid="saved-another">
                  <ChecklistGlyph />
                  {t('saved.essential.another')}
                </button>
              )}
              {essential.next && essential.onNext && (
                <button
                  type="button"
                  className="mp-add__btn mp-add__btn--tonal"
                  onClick={() => essential.next && essential.onNext?.(essential.next.id)}
                  data-testid="saved-next"
                >
                  {t('saved.essential.next', { label: essential.next.label })}
                </button>
              )}
            </>
          )
        ) : (
          <button
            type="button"
            className="mp-add__btn"
            onClick={() => props.onScanNext(bagCover ? bagCover.bagId : undefined)}
            data-testid="scan-next"
          >
            {bagCover ? t('saved.scanNextInto', { bag: bagName }) : t('saved.scanNext')}
          </button>
        )}
        {!props.shopping && (
          <button type="button" className="mp-add__btn mp-add__btn--text" onClick={props.onDone} data-testid="saved-done">
            {t('saved.done')}
          </button>
        )}
      </div>
    </div>
  );
}

function ChecklistGlyph() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path d="m4 7 1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7.5h9M11 13.5h9M11 19.5h9" />
    </svg>
  );
}
