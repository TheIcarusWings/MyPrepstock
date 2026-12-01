// SPDX-License-Identifier: GPL-3.0-only
// The two sheets over the camera backdrop (docs/architecture.md 9.6; artboards Add-1-Product-Found,
// -NotFound-Offline, -NotFound-Online): the product was recognised, or the barcode is new.
import { useTranslation } from 'react-i18next';
import type { AddKind, Category, Location, Product } from '../../../domain/types';
import { formatQuantity } from '../../../i18n/format';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { ViewfinderCorners } from '../scan/ScanIcons';
import { categoryName, locationName, unitName } from '../item/format';

/** The dark backdrop the sheets rise over: the camera is not running here. */
export function SheetBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="mp-add__cam" data-testid="add-sheet">
      <div className="mp-add__cam-view" aria-hidden="true">
        <ViewfinderCorners />
      </div>
      <section className="mp-add__sheet">
        <span className="mp-add__grab" aria-hidden="true" />
        {children}
      </section>
    </div>
  );
}

/** label-check.md §3.7 (artboard 54): the user's remembered numbers for this barcode. */
export interface FoundCorrection {
  /** "1.5 L" (with "each" added by the sheet). */
  value: string | null;
  /** "26 Nov 2026" when the correction was confirmed. */
  checkedOn: string | null;
  /** What Open Food Facts lists, when it differs ("9 L"). */
  offValue: string | null;
}

export function FoundSheet({
  kind,
  name,
  barcode,
  product,
  category,
  usualLocation,
  batchCount,
  totalQuantity,
  brand,
  onNext,
  onNotThis,
  notThisLabel,
  correction = null,
  onCheckDetails,
}: {
  kind: 'known' | 'foundNew';
  name: string;
  barcode: string | null;
  product: Product | null;
  category: Category | undefined;
  usualLocation: Location | undefined;
  batchCount: number;
  totalQuantity: number;
  brand: string | null;
  onNext: () => void;
  onNotThis: () => void;
  /** add-essentials.md E 7.1: "Add a different one" when the product was opened from its line. */
  notThisLabel?: string | undefined;
  correction?: FoundCorrection | null;
  /** "Check details": opens the check step (§3.2), for the roles that are checked. */
  onCheckDetails?: () => void;
}) {
  const { t } = useTranslation('add');
  const known = kind === 'known' && product !== null;
  const meta = [
    brand,
    category ? categoryName(category) : null,
    known ? unitName(product, 1) : null,
  ].filter(Boolean);
  return (
    <SheetBackdrop>
      <p className="mp-add__eyebrow">
        {known ? (barcode ? t('found.recognised') : null) : t('found.fromOff')}
      </p>
      <div className="mp-add__found">
        <span className="mp-add__tile">
          {category ? <ImageSlot id={category.illustrationId} size="tile" photo decorative /> : null}
        </span>
        <div className="mp-add__found-text">
          <h1>{name}</h1>
          {meta.length > 0 && <span className="mp-add__d">{meta.join(' · ')}</span>}
          {barcode && <span className="mp-add__d mp-add__num">{t('found.barcode', { barcode })}</span>}
        </div>
      </div>
      <div className="mp-add__card">
        {known ? (
          <>
            <span className="mp-add__card-t">
              {batchCount > 0
                ? t('found.have', {
                    batches: batchCount,
                    quantity: formatQuantity(totalQuantity, product.unit, product.unitLabel),
                  })
                : t('found.haveNone')}
            </span>
            <span className="mp-add__d">
              {usualLocation && category
                ? t('found.kept', {
                    category: categoryName(category),
                    unit: unitName(product, 2),
                    location: locationName(usualLocation),
                  })
                : t('found.keptNoPlace', {
                    category: category ? categoryName(category) : '',
                    unit: unitName(product, 2),
                  })}
            </span>
          </>
        ) : correction ? (
          <span className="mp-add__found-numbers" data-testid="found-correction">
            <strong>{t('found.yourCorrection')}</strong>
            {correction.value && <span className="mp-add__t mp-add__num">{t('found.each', { value: correction.value })}</span>}
            {correction.checkedOn && (
              <span className="mp-add__d">
                {correction.offValue
                  ? t('found.checkedOn', { date: correction.checkedOn, value: correction.offValue })
                  : t('found.checkedOnSame', { date: correction.checkedOn })}
              </span>
            )}
          </span>
        ) : (
          <span className="mp-add__d">{t('found.newBody')}</span>
        )}
      </div>
      <div className="mp-add__sheet-actions">
        <button type="button" className="mp-add__btn" onClick={onNext} data-testid="found-next">
          {known ? t('found.addMore') : t('found.addIt')}
        </button>
        {(kind === 'known' || onCheckDetails) && (
          <div className={onCheckDetails && kind === 'known' ? 'mp-add__found-links' : undefined}>
            {onCheckDetails && (
              <button type="button" className="mp-add__tx" onClick={onCheckDetails} data-testid="found-check-details">
                {t('found.checkDetails')}
              </button>
            )}
            {kind === 'known' && (
              <button type="button" className="mp-add__tx" onClick={onNotThis} data-testid="found-not-this">
                {notThisLabel ?? t('found.notThis')}
              </button>
            )}
          </div>
        )}
      </div>
    </SheetBackdrop>
  );
}

export type NotFoundVariant = 'offline' | 'slow' | 'online' | 'lookupOff';

/** Which copy the not-found sheet uses (section 9.6, 16.2 O3/O4). */
export function notFoundVariant(
  kind: Extract<AddKind, 'offline' | 'online'>,
  deviceOnline: boolean,
  lookupEnabled: boolean,
): NotFoundVariant {
  if (kind === 'offline') return deviceOnline && lookupEnabled ? 'slow' : 'offline';
  return lookupEnabled ? 'online' : 'lookupOff';
}

export function NotFoundSheet({
  variant,
  barcode,
  onNext,
  onScanAgain,
  onAddToOff,
}: {
  variant: NotFoundVariant;
  barcode: string | null;
  onNext: () => void;
  onScanAgain: () => void;
  onAddToOff: () => void;
}) {
  const { t } = useTranslation('add');
  const { t: tc } = useTranslation();
  const title =
    variant === 'offline'
      ? t('nf.offline.title')
      : variant === 'slow'
        ? t('nf.slow.title')
        : t('nf.title');
  const body =
    variant === 'offline'
      ? t('nf.offline.body')
      : variant === 'slow'
        ? t('nf.slow.body')
        : variant === 'online'
          ? t('nf.online.body')
          : t('nf.lookupOff.body');
  return (
    <SheetBackdrop>
      {variant === 'offline' && (
        <span className="mp-add__offline" data-testid="nf-offline-chip">
          <span>{tc('status.offline')}</span>
        </span>
      )}
      <div className="mp-add__found mp-add__found--nf">
        <span className="mp-add__tile mp-add__tile--code" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24">
            <path d="M4 5v14M7.5 5v14M11 5v14M15.5 5v14M19 5v14M9 5v14" />
          </svg>
        </span>
        <div className="mp-add__found-text">
          <h1 data-testid="nf-title">{title}</h1>
          {barcode && <span className="mp-add__d mp-add__num">{barcode}</span>}
        </div>
      </div>
      <p className="mp-add__body" data-testid="nf-body">
        {body}
      </p>
      <div className="mp-add__sheet-actions">
        <button type="button" className="mp-add__btn" onClick={onNext} data-testid="nf-name-it">
          {t('nf.nameIt')}
        </button>
        <button type="button" className="mp-add__tx" onClick={onScanAgain} data-testid="nf-scan-again">
          {t('nf.scanAgain')}
        </button>
      </div>
      {variant === 'online' && (
        <button type="button" className="mp-add__tx mp-add__tx--quiet" onClick={onAddToOff}>
          {t('nf.addToOff')}
        </button>
      )}
    </SheetBackdrop>
  );
}
