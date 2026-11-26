// SPDX-License-Identifier: GPL-3.0-only
// The Batches group (artboard Item-Detail): quantity and counted amount, "Use first" on the oldest,
// the place, the date with the days left, and the "Add batch" row at the end.
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../../i18n/format';
import type { Location, UnitSystem } from '../../../domain/types';
import { Icon } from '../../components/Icon';
import { ItemIcon } from './icons';
import { kcalText, locationName, massText, quantityText, volumeText } from './format';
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

export function BatchList({
  model,
  locations,
  system,
  onEdit,
  onAdd,
}: {
  model: ItemModel;
  locations: readonly Location[];
  system: UnitSystem;
  onEdit(batchId: string): void;
  onAdd(): void;
}) {
  const { t } = useTranslation('item');
  const { product, rows } = model;

  const relative = (daysLeft: number) =>
    daysLeft < 0 ? t('batches.ago', { days: -daysLeft }) : t('batches.in', { days: daysLeft });

  const dateLine = (row: BatchRow): string => {
    const { due } = row;
    if (due.dueDate === null || due.daysLeft === null) return t('batches.noExpiry');
    const date = formatDate(due.dueDate);
    const label =
      due.kind === 'refill'
        ? t('batches.refillBy', { date })
        : due.daysLeft < 0
          ? t('batches.expired', { date })
          : t('batches.expires', { date });
    return t('batches.line', { date: label, relative: relative(due.daysLeft) });
  };

  return (
    <>
      <h2 className="mp-item__sec">{t('batches.title', { count: rows.length })}</h2>
      <div className="mp-item__grp" data-testid="batch-list">
        {rows.map((row, index) => {
          const location = locations.find((l) => l.id === row.batch.locationId);
          const place = location ? locationName(location) : '';
          const amount = amountText(model, row, system);
          const head = amount
            ? `${quantityText(product, row.batch.quantity)} · ${amount}`
            : quantityText(product, row.batch.quantity);
          return (
            <button
              key={row.batch.id}
              type="button"
              className="mp-item__row mp-item__row--batch"
              data-testid="batch-row"
              aria-label={t('batches.edit.a11y', { summary: `${head}, ${place}` })}
              onClick={() => onEdit(row.batch.id)}
            >
              <span className="mp-item__g mp-item__g--batch">
                <span className="mp-item__batch-head">
                  <span className="mp-item__num mp-item__batch-qty">{head}</span>
                  {index === 0 && <span className="mp-item__badge">{t('batches.useFirst')}</span>}
                </span>
                <span className="mp-item__bl">
                  {/* Go-bag G 8.6: a batch in a bag shows the bag icon before the place. */}
                  {location?.isBag ? <Icon name="bag" size={16} /> : <ItemIcon name="pin" />}
                  {place}
                </span>
                <span className="mp-item__bl mp-item__num">
                  <ItemIcon name="calendar" />
                  {dateLine(row)}
                </span>
                {row.batch.filledOn !== null && (
                  <span className="mp-item__bl mp-item__num">
                    <ItemIcon name="droplet" />
                    {t('batches.filledOn', { date: formatDate(row.batch.filledOn) })}
                  </span>
                )}
              </span>
              <span className="mp-item__ch">
                <ItemIcon name="chevron" size={18} />
              </span>
            </button>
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
    </>
  );
}
