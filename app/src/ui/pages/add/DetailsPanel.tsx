// SPDX-License-Identifier: GPL-3.0-only
// "Add details" on Saved, collapsed until opened (docs/architecture.md 9.7, 8.10): a note, the unit,
// volume or mass, kcal and the exact day of a month-only expiry. They write to the product or batch;
// nothing here is asked in the flow itself. Checked with domain/validation.ts before it writes.
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { lastDayOfMonth, toYearMonth } from '../../../domain/dates';
import { editNumbers } from '../../../domain/labelCheck';
import { needsDetailsFlag } from '../../../domain/product';
import { parseMassInput, parseVolumeInput } from '../../../domain/units';
import { ValidationError, validateProduct } from '../../../domain/validation';
import type { Batch, Category, Product, UnitId } from '../../../domain/types';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { unitName } from '../item/format';
import { unitSymbol } from '../../../i18n/format';

const UNITS: readonly UnitId[] = [
  'unit', 'bottle', 'can', 'carton', 'pack', 'jar', 'bar', 'bag', 'box',
  'tablet', 'kit', 'cartridge', 'battery', 'roll', 'container',
];

const volumeInput = (ml: number | null) => (ml === null ? '' : ml >= 1000 && ml % 10 === 0 ? `${ml / 1000} ${unitSymbol('L')}` : `${ml} ${unitSymbol('ml')}`);
const massInput = (g: number | null) => (g === null ? '' : g >= 1000 && g % 10 === 0 ? `${g / 1000} ${unitSymbol('kg')}` : `${g} ${unitSymbol('g')}`);

export function DetailsPanel({
  product,
  batch,
  category,
}: {
  product: Product;
  batch: Batch | undefined;
  category: Category | undefined;
}) {
  const { t } = useTranslation('add');
  const repositories = useRepositories();
  const ops = useOperations();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(product.notes ?? '');
  const [unit, setUnit] = useState<UnitId>(product.unit === 'custom' ? 'unit' : product.unit);
  const [volume, setVolume] = useState(volumeInput(product.volumeMl));
  const [mass, setMass] = useState(massInput(product.massG));
  const [kcal, setKcal] = useState(product.kcalPerUnit === null ? '' : String(product.kcalPerUnit));
  const [status, setStatus] = useState<'idle' | 'saved' | 'invalid' | 'failed'>('idle');
  const [bad, setBad] = useState<ReadonlySet<string>>(new Set());

  const water = product.kind === 'waterContainer';
  const canPickDay = batch?.expiryPrecision === 'month' && batch.expiryDate !== null;
  const monthEnd = batch?.expiryDate ?? null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const volumeMl = volume.trim() === '' ? null : parseVolumeInput(volume);
    const massG = mass.trim() === '' ? null : parseMassInput(mass);
    const kcalText = kcal.trim();
    const kcalPerUnit = kcalText === '' ? null : Number(kcalText);
    const problems = new Set<string>();
    if (volume.trim() !== '' && volumeMl === null) problems.add('volume');
    if (mass.trim() !== '' && massG === null) problems.add('mass');
    if (kcalPerUnit !== null && !Number.isInteger(kcalPerUnit)) problems.add('kcal');
    if (water && volumeMl === null) problems.add('volume');
    const { next: candidate } = editNumbers(product, {
      notes: note.trim() === '' ? null : note.trim(),
      unit: water ? product.unit : unit,
      volumeMl,
      massG,
      kcalPerUnit,
    } as Partial<Product>);
    candidate.needsDetails = needsDetailsFlag(candidate, category ?? { role: 'other' });
    try {
      validateProduct(candidate, category ? { category } : {});
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      const field = (error as { field?: string }).field;
      problems.add(field === 'volumeMl' ? 'volume' : field === 'massG' ? 'mass' : field === 'kcalPerUnit' ? 'kcal' : (field ?? 'note'));
    }
    setBad(problems);
    if (problems.size > 0) {
      setStatus('invalid');
      return;
    }
    try {
      await repositories.products.update(product.id, {
        notes: candidate.notes,
        unit: candidate.unit,
        volumeMl,
        massG,
        kcalPerUnit,
        needsDetails: candidate.needsDetails,
      });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  };

  const pickDay = async (date: string) => {
    if (!batch || !date) return;
    try {
      await ops.editBatch(batch.id, { expiry: { type: 'day', date } });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <div className="mp-add__group">
      <button
        type="button"
        className="mp-add__row mp-add__row--button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="details-toggle"
      >
        <span className="mp-add__g">
          <span className="mp-add__t">{t('details.title')}</span>
          <span className="mp-add__d">{t('details.hint')}</span>
        </span>
      </button>
      {open && (
        <form className="mp-add__details" onSubmit={(e) => void save(e)} noValidate data-testid="details-form">
          <label className="mp-add__label">
            {t('details.note')}
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {!water && (
            <label className="mp-add__label">
              {t('details.unit')}
              <select value={unit} onChange={(e) => setUnit(e.target.value as UnitId)}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {unitName({ unit: u, unitLabel: null }, 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="mp-add__label">
            {t('details.volume')}
            <input
              type="text"
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              aria-invalid={bad.has('volume') || undefined}
              data-testid="details-volume"
            />
            <span className="mp-add__d">{t('details.volumeHint')}</span>
          </label>
          <label className="mp-add__label">
            {t('details.mass')}
            <input
              type="text"
              value={mass}
              onChange={(e) => setMass(e.target.value)}
              aria-invalid={bad.has('mass') || undefined}
            />
            <span className="mp-add__d">{t('details.massHint')}</span>
          </label>
          <label className="mp-add__label">
            {t('details.kcal')}
            <input
              type="text"
              inputMode="numeric"
              value={kcal}
              onChange={(e) => setKcal(e.target.value)}
              aria-invalid={bad.has('kcal') || undefined}
              data-testid="details-kcal"
            />
          </label>
          {canPickDay && monthEnd && (
            <label className="mp-add__label">
              {t('details.exactDay')}
              <input
                type="date"
                min={`${toYearMonth(monthEnd)}-01`}
                max={lastDayOfMonth(toYearMonth(monthEnd))}
                onChange={(e) => void pickDay(e.target.value)}
              />
            </label>
          )}
          {status === 'invalid' && (
            <p className="mp-add__error" role="alert">
              {t('details.invalid')}
            </p>
          )}
          {status === 'failed' && (
            <p className="mp-add__error" role="alert">
              {t('details.failed')}
            </p>
          )}
          {status === 'saved' && (
            <p className="mp-add__ok" role="status" data-testid="details-saved">
              {t('details.savedMessage')}
            </p>
          )}
          <button type="submit" className="mp-add__btn mp-add__btn--tonal" data-testid="details-save">
            {t('details.save')}
          </button>
        </form>
      )}
    </div>
  );
}
