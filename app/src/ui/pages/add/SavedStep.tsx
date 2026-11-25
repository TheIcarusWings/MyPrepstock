// SPDX-License-Identifier: GPL-3.0-only
// The Saved screen (docs/architecture.md 9.7, 8.6, 8.7, 8.8, 8.10; artboards Add-7-Saved and
// Add-7-Saved-Android): the product line, the batch line (merge or new batch), the cover line, the
// usual-place question, a collapsed "Add details", and the pinned "Scan next" and "Done".
import { useTranslation } from 'react-i18next';
import type {
  AddFlowState,
  AddResult,
  Category,
  Location,
  Readiness,
  Settings,
} from '../../../domain/types';
import { refillBy } from '../../../domain/water';
import { formatDate, formatDays, formatNumber, formatQuantity, formatVolume } from '../../../i18n/format';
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
  onScanNext: () => void;
  onDone: () => void;
}

const kcalText = (kcal: number) => `${formatNumber(Math.round(kcal))} kcal`;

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

  // The tile behind the tick: the saved product's category illustration, else `clipboard` (§13.3).
  const art = data && category ? productIllustration(data, category) : 'clipboard';

  const asked = result.askUsualPlace && state.usualAnswer === null;
  const answered = result.askUsualPlace && state.usualAnswer !== null;

  return (
    <div className="mp-add__saved" data-testid="add-saved">
      <div className="mp-add__done">
        <span className="mp-add__art" data-testid="saved-art" data-illustration={art}>
          <ImageSlot id={art} size="tile" decorative />
          <span className="mp-add__check" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
        </span>
        <h1>{t('saved.title')}</h1>
      </div>
      <div className="mp-add__group mp-add__group--lines">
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
      {data && <DetailsPanel product={data} batch={batch} category={category} />}
      <div className="mp-add__bar">
        <button type="button" className="mp-add__btn" onClick={props.onScanNext} data-testid="scan-next">
          {t('saved.scanNext')}
        </button>
        <button type="button" className="mp-add__btn mp-add__btn--text" onClick={props.onDone} data-testid="saved-done">
          {t('saved.done')}
        </button>
      </div>
    </div>
  );
}
