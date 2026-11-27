// SPDX-License-Identifier: GPL-3.0-only
// History (docs/architecture.md 4.8): the live StockEvents of the product, newest first. Not drawn
// when there are none (S8).
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../../i18n/format';
import type { Location, Product, StockEvent } from '../../../domain/types';
import { localDateOfInstant, locationName, quantityText } from './format';

export function HistoryGroup({
  events,
  product,
  locations,
}: {
  events: readonly StockEvent[];
  product: Product;
  locations: readonly Location[];
}) {
  const { t } = useTranslation('item');
  if (events.length === 0) return null;

  const place = (id: string | null) => {
    const location = locations.find((l) => l.id === id);
    return location ? locationName(location) : '—';
  };

  const title = (e: StockEvent): string => {
    // A refill or a move that keeps the containers in their batch has a delta of 0.
    const units = e.quantityDelta !== 0 ? Math.abs(e.quantityDelta) : e.quantityBefore;
    const quantity = quantityText(product, units);
    switch (e.type) {
      case 'add':
        return t('history.added', { quantity });
      case 'use':
        return t('history.used', { quantity });
      case 'replace':
        return t('history.replaced', { quantity });
      case 'donate':
        return t('history.donated', { quantity });
      case 'discard':
        return t('history.discarded', { quantity });
      case 'refill':
        return t('history.refilled', { quantity });
      case 'move':
        return t('history.moved', { quantity });
      case 'adjust':
        // label-check.md §6.3: an edit that changed only the date.
        if (e.quantityDelta === 0 && e.previousExpiryPrecision != null) return t('history.redated');
        return t('history.adjusted');
      case 'import':
        return t('history.imported', { quantity });
    }
  };

  const sub = (e: StockEvent): string => {
    const location = place(e.locationId);
    switch (e.type) {
      case 'add':
      case 'import':
        if (e.filledOn !== null) return t('history.sub.filled', { location, date: formatDate(e.filledOn) });
        if (e.expiryDate !== null) return t('history.sub.expires', { location, date: formatDate(e.expiryDate) });
        return t('history.sub.noExpiry', { location });
      case 'use':
        // §6.2: "From the Pantry batch (Jun 2028)", without "(oldest)".
        if (e.expiryDate !== null) return t('history.usedFrom', { location, date: formatDate(e.expiryDate) });
        return t('history.sub.from', { location });
      case 'replace':
      case 'donate':
      case 'discard':
        return t('history.sub.from', { location });
      case 'refill':
        return e.filledOn !== null
          ? t('history.sub.filled', { location, date: formatDate(e.filledOn) })
          : location;
      case 'move':
        return e.previousLocationId !== null
          ? t('history.sub.moved', { from: place(e.previousLocationId), location })
          : location;
      case 'adjust':
        if (e.quantityDelta === 0 && e.previousExpiryPrecision != null) {
          return t('history.sub.redated', {
            location,
            before: e.previousExpiryDate === null ? t('batches.noExpiry') : formatDate(e.previousExpiryDate),
            after: e.expiryDate === null ? t('batches.noExpiry') : formatDate(e.expiryDate),
          });
        }
        return t('history.sub.adjusted', {
          location,
          before: String(e.quantityBefore),
          after: String(e.quantityBefore + e.quantityDelta),
        });
    }
  };

  return (
    <>
      <h2 className="mp-item__sec">{t('history.title')}</h2>
      <div className="mp-item__grp" data-testid="history">
        {events.map((e) => (
          <div key={e.id} className="mp-item__row mp-item__row--static" data-testid="history-row">
            <span className="mp-item__g">
              <span className="mp-item__t">{title(e)}</span>
              <span className="mp-item__d">{sub(e)}</span>
            </span>
            <span className="mp-item__d mp-item__num mp-item__when">
              {formatDate(localDateOfInstant(e.occurredAt))}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
