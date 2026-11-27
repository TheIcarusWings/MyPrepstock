// SPDX-License-Identifier: GPL-3.0-only
// Details, the Open Food Facts line and Notes (artboard Item-Detail). A row that does not apply is
// not drawn: no energy row for water, no barcode row without a barcode, no notes group without notes.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MissingDetail } from '../../../domain/product';
import { getPreset } from '../../../presets';
import i18n from '../../../i18n';
import { formatNumber, unitSymbol } from '../../../i18n/format';
import type { Location, Settings } from '../../../domain/types';
import type { OffAttribution } from '../../../services/off/types';
import { ItemIcon } from './icons';
import { categoryName, kcalText, locationName, massText, volumeText } from './format';
import type { ItemModel } from './model';

/** The label of a checklist line of the household's preset, or the id when the preset lacks it. */
export function essentialLabel(presetId: string, essentialId: string): string {
  const item = getPreset(presetId).essentials.find((e) => e.id === essentialId);
  if (!item) return essentialId;
  const t = i18n.t as unknown as (k: string, o: { ns: string }) => string;
  return t(item.labelKey, { ns: 'presets' });
}

export function DetailsGroup({
  model,
  settings,
  locations,
  attribution,
  onOpenAttribution,
  onFix,
  label,
  notChecked = false,
}: {
  model: ItemModel;
  settings: Settings;
  locations: readonly Location[];
  attribution: OffAttribution;
  onOpenAttribution(url: string): void;
  /** A row under it, "Add the weight to count it", opens Edit on that field. */
  onFix?(missing: MissingDetail): void;
  /**
   * label-check.md §3.6: the check card (size and energy with their sources) heads the section; the
   * plain Size and Energy rows are then left out.
   */
  label?: ReactNode;
  /** "Not checked yet" next to the title (§3.6). */
  notChecked?: boolean;
}) {
  const { t } = useTranslation('item');
  const { product, category, role, perUnit } = model;
  const system = settings.unitSystem;

  let countsToward: string;
  if (role === 'other') countsToward = t('details.counts.checklist');
  else if (perUnit === null) countsToward = t('details.counts.notCounted');
  else if (role === 'water')
    countsToward = t('details.counts.water', {
      category: categoryName(category),
      volume: volumeText(perUnit, system),
    });
  else if (role === 'food')
    countsToward = t('details.counts.food', {
      category: categoryName(category),
      kcal: formatNumber(perUnit),
    });
  else
    countsToward = t('details.counts.petFood', {
      category: categoryName(category),
      mass: massText(perUnit, system),
    });

  const size =
    label || role === 'water' || role === 'petFood'
      ? null
      : [
          product.volumeMl !== null ? volumeText(product.volumeMl, system) : null,
          product.massG !== null ? massText(product.massG, system) : null,
        ]
          .filter((s): s is string => s !== null)
          .join(' · ') || null;

  const usual = locations.find((l) => l.id === product.usualLocationId);
  const showEnergy = !label && product.kcalPer100 !== null && product.kcalBasis !== null && role !== 'water';
  const rule =
    role === 'water'
      ? product.kind === 'waterContainer'
        ? t('details.rule.selfFilled', { months: settings.waterRotationMonths })
        : t('details.rule.sealed')
      : null;

  // The attribution sentence with the link in place of {source}.
  const marker = '\u0000';
  const [before = '', after = ''] = t('off.attribution', { source: marker }).split(marker);

  return (
    <>
      <h2 className="mp-item__sec mp-item__sec--badge">
        <span>{t('details.title')}</span>
        {notChecked && (
          <span className="mp-item__badge mp-item__badge--todo" data-testid="not-checked">
            {t('details.notChecked')}
          </span>
        )}
      </h2>
      {label}
      <div className={`mp-item__grp${label ? ' mp-item__grp--after-label' : ''}`} data-testid="details">
        {product.barcode !== null && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__t mp-item__grow">{t('details.barcode')}</span>
            <ItemIcon name="barcode" size={18} />
            <span className="mp-item__v mp-item__num">{product.barcode}</span>
          </div>
        )}
        {product.brand !== null && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__t mp-item__grow">{t('details.brand')}</span>
            <span className="mp-item__v">{product.brand}</span>
          </div>
        )}
        <div className="mp-item__row mp-item__row--static">
          <span className="mp-item__t mp-item__grow">{t('details.countsToward')}</span>
          <span className="mp-item__v mp-item__num">{countsToward}</span>
        </div>
        {perUnit === null && model.missing !== null && onFix && (
          <button
            type="button"
            className="mp-item__row mp-item__row--action"
            data-testid="counts-fix"
            onClick={() => onFix(model.missing as MissingDetail)}
          >
            <span className="mp-item__t">{t(`details.counts.add.${model.missing}`)}</span>
          </button>
        )}
        {size !== null && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__t mp-item__grow">{t('details.size')}</span>
            <span className="mp-item__v mp-item__num">{size}</span>
          </div>
        )}
        {showEnergy && (
          <div className="mp-item__row mp-item__row--static" data-testid="energy-row">
            <span className="mp-item__t mp-item__grow">{t('details.energy')}</span>
            <span className="mp-item__v mp-item__num">
              {t('details.energyValue', {
                kcal: formatNumber(product.kcalPer100 as number, { maximumFractionDigits: 1 }),
                basis: product.kcalBasis === null ? '' : unitSymbol(product.kcalBasis),
              })}
            </span>
          </div>
        )}
        {product.kcalPerUnit !== null && role === 'other' && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__t mp-item__grow">{t('details.energy')}</span>
            <span className="mp-item__v mp-item__num">{kcalText(product.kcalPerUnit)}</span>
          </div>
        )}
        {usual && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__t mp-item__grow">{t('details.usualPlace')}</span>
            <span className="mp-item__v">{locationName(usual)}</span>
          </div>
        )}
        {product.essentialId !== null && (
          <div className="mp-item__row mp-item__row--static" data-testid="checklist-row">
            <span className="mp-item__t mp-item__grow">{t('details.checklistItem')}</span>
            <span className="mp-item__v">
              {essentialLabel(settings.countryPresetId, product.essentialId)}
            </span>
          </div>
        )}
        {rule !== null && (
          <div className="mp-item__row mp-item__row--static">
            <span className="mp-item__g">
              <span className="mp-item__t">{t('details.expiryRule')}</span>
              <span className="mp-item__d">{rule}</span>
            </span>
          </div>
        )}
      </div>
      {product.source === 'off' && (
        <p className="mp-item__foot" data-testid="off-attribution">
          {before}
          <button
            type="button"
            className="mp-item__link"
            onClick={() => onOpenAttribution(attribution.url)}
          >
            {attribution.name}
          </button>
          {after}
        </p>
      )}

      {product.notes !== null && (
        <>
          <h2 className="mp-item__sec">{t('notes.title')}</h2>
          <div className="mp-item__grp mp-item__notes" data-testid="notes">
            <p>{product.notes}</p>
          </div>
        </>
      )}
    </>
  );
}
