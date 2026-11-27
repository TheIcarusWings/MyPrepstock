// SPDX-License-Identifier: GPL-3.0-only
// The Batches group (artboard Item-Detail; docs/design/label-check.md §6.2, §6.4, artboard 61): each
// row leads with its date ("Mar 2028", "15 Nov 2028", "No expiry", "Filled 24 Nov"), then the
// quantity, the place and the days left; "Use first" on the oldest; a "Use" button at the end of
// each row takes one unit from that batch at once (with Undo); the title counts distinct dates.
import { useTranslation } from 'react-i18next';
import { distinctDueDates } from '../../../domain/expiry';
import { formatDate } from '../../../i18n/format';
import type { Location, UnitSystem } from '../../../domain/types';
import { Icon } from '../../components/Icon';
import { ItemIcon } from './icons';
import { dateByPrecision, kcalText, locationName, massText, quantityText, volumeText } from './format';
import type { BatchRow, ItemModel } from './model';

export function amountText(model: ItemModel, row: BatchRow, system: UnitSystem): string | null {
  if (row.amount === null) return null;
  switch (model.role) {
    case 'water':
      return volumeText(row.amount, system);
    case 'food':
      return kcalText(row.amount);
    case 'petFood':
      return massText(row.amount, system);
    case 'other':
      return null;
  }
}

/** The date a batch row leads with (§6.4). */
export function batchDateText(row: BatchRow, t: (key: string, o?: Record<string, unknown>) => string): string {
  const { batch } = row;
  if (batch.filledOn !== null) return t('batches.filledShort', { date: formatDate(batch.filledOn) });
  if (batch.expiryDate === null) return t('batches.noExpiry');
  return dateByPrecision(batch.expiryDate, batch.expiryPrecision);
}

export function BatchList({
  model,
  locations,
  system,
  onEdit,
  onAdd,
  onUseOne,
  busy = false,
}: {
  model: ItemModel;
  locations: readonly Location[];
  system: UnitSystem;
  onEdit(batchId: string): void;
  onAdd(): void;
  /** §6.2: "Use" on a batch row takes one unit from that batch. */
  onUseOne?(batchId: string): void;
  busy?: boolean;
  today?: string;
}) {
  const { t: tt } = useTranslation('item');
  const t = tt as unknown as (key: string, o?: Record<string, unknown>) => string;
  const { product, rows } = model;
  const dates = distinctDueDates(rows.map((r) => r.due));

  const relative = (row: BatchRow): string | null => {
    const { due } = row;
    if (due.dueDate === null || due.daysLeft === null) return null;
    if (due.kind === 'refill') return t('batches.refillBy', { date: formatDate(due.dueDate) });
    return due.daysLeft < 0 ? t('batches.ago', { days: -due.daysLeft }) : t('batches.in', { days: due.daysLeft });
  };

  return (
    <>
      <h2 className="mp-item__sec">
        {dates >= 2 ? t('batches.titleDates', { count: dates }) : t('batches.title', { count: rows.length })}
      </h2>
      <div className="mp-item__grp" data-testid="batch-list">
        {rows.map((row, index) => {
          const location = locations.find((l) => l.id === row.batch.locationId);
          const place = location ? locationName(location) : '';
          const amount = amountText(model, row, system);
          const head = amount
            ? `${quantityText(product, row.batch.quantity)} · ${amount}`
            : quantityText(product, row.batch.quantity);
          const date = batchDateText(row, t);
          const expired = row.due.kind === 'expiry' && row.due.daysLeft !== null && row.due.daysLeft < 0;
          const when = relative(row);
          return (
            <div key={row.batch.id} className="mp-item__batch" data-testid="batch-row-wrap">
              <button
                type="button"
                className="mp-item__row mp-item__row--batch"
                data-testid="batch-row"
                aria-label={t('batches.edit.a11y', {
                  summary: [expired ? t('batches.expired', { date }) : date, head, place, index === 0 ? t('batches.useFirst') : null]
                    .filter(Boolean)
                    .join(', '),
                })}
                onClick={() => onEdit(row.batch.id)}
              >
                <span className="mp-item__g mp-item__g--batch">
                  <span className="mp-item__batch-head">
                    <span className="mp-item__num mp-item__batch-date" data-testid="batch-date">
                      {expired ? t('batches.expired', { date }) : date}
                    </span>
                    {index === 0 && <span className="mp-item__badge">{t('batches.useFirst')}</span>}
                  </span>
                  <span className="mp-item__bl mp-item__num" data-testid="batch-meta">
                    <span className="mp-item__batch-qty">{head}</span>
                    <span aria-hidden="true">·</span>
                    {/* Go-bag G 8.6: a batch in a bag shows the bag icon before the place. */}
                    {location?.isBag ? <Icon name="bag" size={16} /> : <ItemIcon name="pin" />}
                    <span>{place}</span>
                    {when && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{when}</span>
                      </>
                    )}
                  </span>
                </span>
                <span className="mp-item__ch">
                  <ItemIcon name="chevron" size={18} />
                </span>
              </button>
              {onUseOne && (
                <button
                  type="button"
                  className="mp-item__use-one"
                  disabled={busy}
                  onClick={() => onUseOne(row.batch.id)}
                  aria-label={t('use.row.a11y', { unit: quantityText(product, 1, 'object'), date })}
                  data-testid="batch-use-one"
                >
                  {t('use.row.label')}
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="mp-item__row mp-item__row--action"
          data-testid="add-batch"
          onClick={onAdd}
        >
          <ItemIcon name="plus" size={20} />
          <span className="mp-item__t">{t('batches.add')}</span>
        </button>
      </div>
      <p className="mp-item__foot">{t('batches.foot')}</p>
    </>
  );
}
