// SPDX-License-Identifier: GPL-3.0-only
// A line's details (docs/design/shopping-list.md SL 6, artboard 134; desktop side pane, artboard 145).
// Water, food and pet food: the pack options of SL 5.3 as a radio group, each with its sum, plus
// "Any"; the choice is saved. Every worked-out line: "Not this trip" (or "Put back"). The user's own
// lines: name, amount and aisle, and "Remove from list".
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackOption, ShoppingLine } from '../../../domain/shopping';
import type { Category, Product } from '../../../domain/types';
import { roundHalfUp } from '../../../domain/units';
import { formatDate, formatMass, formatNumber, formatVolume, countText } from '../../../i18n/format';
import { unitWord } from '../../../i18n/shopping';
import type { LineText } from './text';

export interface LineDetailProps {
  line: ShoppingLine;
  text: LineText;
  products: readonly Product[];
  categories: readonly Category[];
  onPack(choice: string | 'any'): void;
  onLeftOut(leftOut: boolean): void;
  onSave(edit: { name?: string; quantity: number | null; categoryId?: string | null }): void;
  onRemove(): void;
  onDone(): void;
}

/** The gap in the unit people buy in: litres, kcal or kilograms (for the sum line). */
function inBuyUnit(resource: 'water' | 'food' | 'petFood', amount: number): number {
  return resource === 'food' ? amount : amount / 1000;
}

function totalText(resource: 'water' | 'food' | 'petFood', amount: number): string {
  if (resource === 'water') return formatVolume(amount);
  if (resource === 'food') return `${formatNumber(amount)} kcal`;
  return formatMass(amount);
}

export function LineDetail(props: LineDetailProps) {
  const { line, text, products } = props;
  const { t } = useTranslation('shopping');
  const own = line.kind === 'manual' || line.kind === 'product';

  if (own) return <OwnLine {...props} />;

  const gap = line.gap;
  const optionLabel = (o: PackOption) => {
    const p = products.find((x) => x.id === o.productId);
    const word = unitWord({ ...line, productId: o.productId }, o.count, text.ctx);
    return t('detail.option', { quantity: countText(o.count, word), name: p?.name ?? '' });
  };
  const sumLabel = (o: PackOption, first: boolean) => {
    if (!gap) return '';
    const short = inBuyUnit(gap.resource, gap.toBuy);
    const size = inBuyUnit(gap.resource, o.perUnit);
    const exact = gap.toBuy % o.perUnit === 0;
    const raw = roundHalfUp(gap.toBuy / o.perUnit, 1);
    const sum = t(exact ? 'detail.sumExact' : 'detail.sum', {
      short: formatNumber(short, { maximumFractionDigits: 2 }),
      size: formatNumber(size, { maximumFractionDigits: 2 }),
      raw: formatNumber(raw, { maximumFractionDigits: 1 }),
    });
    return first ? `${sum} · ${t('detail.most')}` : sum;
  };

  return (
    <div className="mp-sl-detail" data-testid="line-detail">
      {gap ? (
        <>
          <p className="mp-sl-explain mp-num">
            {t('detail.explain', {
              stock: text.resourceAmount(gap.resource, gap.stock),
              target: text.resourceAmount(gap.resource, gap.target),
              short: text.resourceAmount(gap.resource, gap.short),
            })}
          </p>
          {gap.resource === 'food' && <p className="mp-sl-explain mp-num">{t('detail.orAny', { amount: formatNumber(gap.toBuy) })}</p>}
          <div className="mp-sl-opts" role="radiogroup" aria-label={t('detail.buyAs')} data-testid="pack-options">
            {gap.options.map((o, i) => {
              const on = gap.chosen?.productId === o.productId;
              return (
                <button
                  key={o.productId}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`mp-sl-opt${on ? ' on' : ''}`}
                  data-testid={`pack-${o.productId}`}
                  onClick={() => props.onPack(o.productId)}
                  {...(on ? { 'data-autofocus': true } : {})}
                >
                  <span className="mp-sl-ring" aria-hidden="true" />
                  <span className="mp-sl-g">
                    <span className="mp-sl-t">{optionLabel(o)}</span>
                    <span className="mp-sl-d mp-num">{sumLabel(o, i === 0)}</span>
                  </span>
                  <span className="mp-sl-v mp-num">{totalText(gap.resource, o.count * o.perUnit)}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={gap.any || gap.options.length === 0}
              className={`mp-sl-opt${gap.any || gap.options.length === 0 ? ' on' : ''}`}
              data-testid="pack-any"
              onClick={() => props.onPack('any')}
            >
              <span className="mp-sl-ring" aria-hidden="true" />
              <span className="mp-sl-g">
                <span className="mp-sl-t">{t('detail.any', { resource: gap.resource === 'petFood' ? 'other' : gap.resource })}</span>
                <span className="mp-sl-d mp-num">{t('detail.anySub', { amount: text.resourceAmount(gap.resource, gap.toBuy) })}</span>
              </span>
              <span className="mp-sl-v mp-num">{text.resourceAmount(gap.resource, gap.toBuy)}</span>
            </button>
          </div>
        </>
      ) : line.rep ? (
        <p className="mp-sl-explain mp-num">
          {t('detail.replaceExplain', { count: line.rep.dueUnits, date: formatDate(line.rep.urgent.dueDate as string) })}
        </p>
      ) : line.essential ? (
        <p className="mp-sl-explain mp-num">{text.sub(line)}</p>
      ) : null}
      <div className="mp-sl-two">
        <button
          type="button"
          className="mp-sl-btn mp-sl-btn--tonal"
          data-testid={line.leftOut ? 'line-put-back' : 'line-not-this-trip'}
          onClick={() => props.onLeftOut(!line.leftOut)}
        >
          {t(line.leftOut ? 'detail.putBack' : 'detail.notThisTrip')}
        </button>
        <button type="button" className="mp-sl-btn" data-testid="line-done" onClick={props.onDone}>
          {t('detail.done')}
        </button>
      </div>
    </div>
  );
}

/** The user's own line: name (typed lines), amount and aisle, and "Remove from list". */
function OwnLine(props: LineDetailProps) {
  const { line, text, categories } = props;
  const { t } = useTranslation('shopping');
  const manual = line.kind === 'manual';
  const [name, setName] = useState(line.name ?? '');
  const [quantity, setQuantity] = useState<number | null>(line.count);
  const [categoryId, setCategoryId] = useState<string>(line.categoryId);
  const valid = !manual || name.trim().length > 0;
  return (
    <div className="mp-sl-detail" data-testid="line-detail">
      <div className="mp-sl-form">
        {manual ? (
          <label className="mp-sl-field">
            <span className="mp-sl-lab">{t('add.name')}</span>
            <input
              className="mp-sl-in"
              type="text"
              value={name}
              maxLength={120}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
              data-testid="line-name"
              data-autofocus
            />
          </label>
        ) : (
          <p className="mp-sl-explain">{text.name(line)}</p>
        )}
        <QuantityField value={quantity} onChange={setQuantity} />
        {manual && (
          <label className="mp-sl-field">
            <span className="mp-sl-lab">{t('add.aisle')}</span>
            <select className="mp-sl-in" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} data-testid="line-aisle">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {text.aisle(c.id)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="mp-sl-two">
        <button type="button" className="mp-sl-btn mp-sl-btn--danger" data-testid="line-remove" onClick={props.onRemove}>
          {t('detail.remove')}
        </button>
        <button
          type="button"
          className="mp-sl-btn"
          disabled={!valid}
          data-testid="line-save"
          onClick={() => props.onSave({ ...(manual ? { name, categoryId } : {}), quantity })}
        >
          {t('detail.save')}
        </button>
      </div>
    </div>
  );
}

/** "How many (optional)" with a stepper: 44 px buttons, an output, nothing below 1 but "none". */
export function QuantityField({ value, onChange }: { value: number | null; onChange(v: number | null): void }) {
  const { t } = useTranslation('shopping');
  return (
    <div className="mp-sl-field mp-sl-field--row">
      <span className="mp-sl-lab" id="mp-sl-qty">
        {t('add.howMany')} <span className="mp-sl-quiet">{t('add.optional')}</span>
      </span>
      <span className="mp-sl-stp" role="group" aria-labelledby="mp-sl-qty">
        <button
          type="button"
          aria-label={t('add.fewer')}
          disabled={value === null}
          onClick={() => onChange(value === null || value <= 1 ? null : value - 1)}
          data-testid="qty-minus"
        >
          −
        </button>
        <output className="mp-num" data-testid="qty-value" aria-live="polite">
          {value === null ? '–' : formatNumber(value)}
        </output>
        <button
          type="button"
          aria-label={t('add.more')}
          disabled={value !== null && value >= 9999}
          onClick={() => onChange(value === null ? 1 : value + 1)}
          data-testid="qty-plus"
        >
          +
        </button>
      </span>
    </div>
  );
}
