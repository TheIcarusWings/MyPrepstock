// SPDX-License-Identifier: GPL-3.0-only
// The "Use from stock" card (docs/architecture.md 8.5): a stepper that stops at the stock (E5), the
// "Use N unit" button and the line that says where the units come from, oldest batch first.
import { useTranslation } from 'react-i18next';
import { formatDate, formatList } from '../../../i18n/format';
import type { Location, Settings } from '../../../domain/types';
import { Stepper } from '../../components/Stepper';
import { locationName, quantityText } from './format';
import { planUseOf, type ItemModel } from './model';

export function UseCard({
  model,
  settings,
  locations,
  amount,
  busy,
  onAmount,
  onUse,
  onUseFromAnother,
}: {
  model: ItemModel;
  settings: Settings;
  locations: readonly Location[];
  amount: number;
  busy: boolean;
  onAmount(n: number): void;
  onUse(): void;
  /** label-check.md §6.2: opens "Use from which batch?" (only with more than one batch). */
  onUseFromAnother?: () => void;
}) {
  const { t } = useTranslation('item');
  const { product, total } = model;
  const n = Math.min(Math.max(amount, 1), total);
  const plan = planUseOf(model, settings, n);
  const place = (locationId: string) => {
    const location = locations.find((l) => l.id === locationId);
    return location ? locationName(location) : '';
  };

  let helper = '';
  const first = plan[0];
  if (plan.length === 1 && first) {
    const { due, batch } = first.row;
    const location = place(batch.locationId);
    helper =
      due.kind === 'expiry' && due.dueDate !== null
        ? t('use.helper.expires', { location, date: formatDate(due.dueDate) })
        : due.kind === 'refill' && due.dueDate !== null
          ? t('use.helper.refill', { location, date: formatDate(due.dueDate) })
          : t('use.helper.plain', { location });
  } else if (plan.length > 1) {
    const list = formatList(
      plan.map((p) =>
        t('use.helper.part', { quantity: String(p.take), location: place(p.row.batch.locationId) }),
      ),
      'enumeration',
    );
    helper = t('use.helper.many', { list });
  }

  return (
    <section className="mp-item__grp mp-item__use" aria-label={t('use.group.a11y')}>
      <div className="mp-item__use-row">
        <Stepper
          value={n}
          min={1}
          max={total}
          onChange={onAmount}
          label={t('use.stepper.a11y')}
          decrementLabel={t('use.stepper.less')}
          incrementLabel={t('use.stepper.more')}
        />
        <button
          type="button"
          className="mp-item__btn"
          disabled={busy}
          onClick={onUse}
          data-testid="use-button"
        >
          {t('use.button', { quantity: quantityText(product, n, 'object') })}
        </button>
      </div>
      <p className="mp-item__help" data-testid="use-helper">
        {helper}
      </p>
      {onUseFromAnother && (
        <button type="button" className="mp-item__link mp-item__use-other" onClick={onUseFromAnother} data-testid="use-from-another">
          {t('use.fromAnother')}
        </button>
      )}
    </section>
  );
}
