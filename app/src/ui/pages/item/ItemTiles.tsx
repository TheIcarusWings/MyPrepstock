// SPDX-License-Identifier: GPL-3.0-only
// The three tiles under the title (docs/architecture.md 8.2): quantity, counted amount and days, and
// earliest expiry. A tile that does not apply is left out. While the Undo toast of a "Use" is up the
// first two show "was ..." (artboard Item-Detail-Undo). "Not counted" names the missing detail (the
// weight, not the kcal, when only kcal per 100 g is known) and opens Edit on that field.
import { useTranslation } from 'react-i18next';
import { formatDays, formatNumber } from '../../../i18n/format';
import type { MissingDetail } from '../../../domain/product';
import type { UnitSystem } from '../../../domain/types';
import { dateByPrecision, massText, unitName, volumeText } from './format';
import type { ItemModel } from './model';

export interface WasValues {
  total: number;
  counted: number | null;
}

interface Tile {
  key: string;
  value: string;
  label: string;
  /** Set on "Not counted": the tile is a button that opens Edit on the missing field. */
  fix?: MissingDetail;
}

export function ItemTiles({
  model,
  system,
  was,
  onFix,
}: {
  model: ItemModel;
  system: UnitSystem;
  was: WasValues | null;
  onFix?(missing: MissingDetail): void;
}) {
  const { t } = useTranslation('item');
  const { product, role, total, counted, days, earliest, perUnit } = model;
  const tiles: Tile[] = [];

  // 1. Quantity.
  tiles.push({
    key: 'quantity',
    value: formatNumber(total),
    label: was
      ? t('tiles.quantityWas', { unit: unitName(product, total), before: formatNumber(was.total) })
      : unitName(product, total),
  });

  // 2. Counted amount and days (water, food and pet food only).
  if (role !== 'other') {
    if (perUnit === null || counted === null) {
      const missing = model.missing ?? (role === 'water' ? 'volume' : role === 'food' ? 'kcal' : 'mass');
      tiles.push({
        key: 'counted',
        value: t('tiles.notCounted.value'),
        label: t(`tiles.notCounted.${missing}`),
        fix: missing,
      });
    } else {
      const amount = (n: number) =>
        role === 'water' ? volumeText(n, system) : role === 'food' ? formatNumber(n) : massText(n, system);
      const d = days === null ? null : formatDays(days);
      let label: string;
      if (was && was.counted !== null) {
        if (role === 'food') label = t('tiles.food.was', { before: formatNumber(was.counted) });
        else if (d === null) label = t(`tiles.${role}.none`);
        else label = t(`tiles.${role}.was`, { days: d, before: amount(was.counted) });
      } else if (d === null) label = t(`tiles.${role}.none`);
      else label = t(`tiles.${role}.days`, { days: d });
      tiles.push({ key: 'counted', value: amount(counted), label });
    }
  }

  // 3. Earliest expiry, or earliest refill-by for self-filled water.
  if (earliest) {
    tiles.push({
      key: 'expiry',
      value: dateByPrecision(earliest.date, earliest.precision),
      // label-check.md §6.4: "Mar 2028 / first of 3 dates".
      label:
        model.dates >= 2 && earliest.kind === 'expiry'
          ? t('tiles.firstOf', { count: model.dates })
          : t(earliest.kind === 'refill' ? 'tiles.expiry.refill' : 'tiles.expiry.label'),
    });
  } else {
    tiles.push({
      key: 'expiry',
      value: total === 0 ? '—' : t('tiles.expiry.none'),
      label: t('tiles.expiry.label'),
    });
  }

  return (
    <div className="mp-item__tiles" data-count={tiles.length} data-testid="item-tiles">
      {tiles.map((tile) =>
        tile.fix && onFix ? (
          <button
            key={tile.key}
            type="button"
            className="mp-item__tile mp-item__tile--fix"
            data-testid={`tile-${tile.key}`}
            data-missing={tile.fix}
            onClick={() => onFix(tile.fix as MissingDetail)}
          >
            <b>{tile.value}</b>
            <span>{tile.label}</span>
          </button>
        ) : (
          <div key={tile.key} className="mp-item__tile" data-testid={`tile-${tile.key}`}>
            <b>{tile.value}</b>
            <span>{tile.label}</span>
          </div>
        ),
      )}
    </div>
  );
}
