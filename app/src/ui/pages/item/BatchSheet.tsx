// SPDX-License-Identifier: GPL-3.0-only
// Edit one batch (docs/architecture.md 8.6 rule 7, 8.8, 4.8): quantity, expiry or fill date, place;
// "Refilled today" for self-filled water; "Remove batch". A new date or place that matches another
// batch merges into it (the operation does that); the sheet says so before saving and the save
// button reads "Save and join" (docs/design/label-check.md §6.3, artboard 63). Every edit comes back
// as a toast message with the groupId that Undo takes.
import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLocalDate, isYearMonth, lastDayOfMonth, toYearMonth } from '../../../domain/dates';
import { mergeKeysEqual } from '../../../domain/stock';
import type { Batch, ExpiryAnswer, Id, Location, LocalDate } from '../../../domain/types';
import { Stepper } from '../../components/Stepper';
import { useOperations } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { Field } from './Field';
import { dateByPrecision, locationName, quantityText, unitName } from './format';
import { batchDateText } from './BatchList';
import type { ItemModel } from './model';

export interface BatchOutcome {
  message: string;
  /** The History group Undo restores; `null` when nothing that has a History line changed. */
  groupId: Id | null;
}

type Mode = 'month' | 'day' | 'none';

export function BatchSheet({
  batch,
  model,
  locations,
  today,
  onClose,
  onDone,
  onMoveToBag,
}: {
  /** `null` = closed. */
  batch: Batch | null;
  model: ItemModel;
  locations: readonly Location[];
  today: LocalDate;
  onClose(): void;
  onDone(outcome: BatchOutcome): void;
  /** Go-bag G 8.6: "Move to a bag…" (only while a bag exists). */
  onMoveToBag?: (batchId: Id) => void;
}) {
  const { t } = useTranslation('item');
  const { t: tc } = useTranslation();
  return (
    <IonModal
      isOpen={batch !== null}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="mp-item-sheet"
      data-testid="batch-sheet"
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{tc('actions.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('batchSheet.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {batch && (
          <BatchForm
            batch={batch}
            model={model}
            locations={locations}
            today={today}
            onDone={onDone}
          />
        )}
        {batch && onMoveToBag && locations.some((l) => l.isBag && l.id !== batch.locationId) && (
          <div className="mp-item__movebag">
            <button
              type="button"
              className="mp-item__btn mp-item__btn--tonal"
              data-testid="batch-move-to-bag"
              onClick={() => onMoveToBag(batch.id)}
            >
              {t('batch.moveToBag')}
            </button>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}

function initialMode(batch: Batch): Mode {
  return batch.expiryPrecision === 'none' ? 'none' : batch.expiryPrecision;
}

function BatchForm({
  batch,
  model,
  locations,
  today,
  onDone,
}: {
  batch: Batch;
  model: ItemModel;
  locations: readonly Location[];
  today: LocalDate;
  onDone(outcome: BatchOutcome): void;
}) {
  const { t } = useTranslation('item');
  const ops = useOperations();
  const { platform } = useServices();
  const { product } = model;
  const selfFilled = product.kind === 'waterContainer';

  const [quantity, setQuantity] = useState(String(batch.quantity));
  const [mode, setMode] = useState<Mode>(initialMode(batch));
  const [month, setMonth] = useState(batch.expiryDate ? toYearMonth(batch.expiryDate) : '');
  const [day, setDay] = useState(batch.expiryDate ?? '');
  const [filledOn, setFilledOn] = useState(batch.filledOn ?? '');
  const [locationId, setLocationId] = useState(batch.locationId);
  const [refillCount, setRefillCount] = useState(batch.quantity);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [errors, setErrors] = useState<{ quantity?: string; date?: string }>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const nameOf = (id: Id) => {
    const location = locations.find((l) => l.id === id);
    return location ? locationName(location) : '';
  };

  /* label-check.md §6.3: the batch these values would join, before saving. */
  const pendingDate: string | null = selfFilled
    ? null
    : mode === 'month'
      ? isYearMonth(month)
        ? lastDayOfMonth(month)
        : batch.expiryDate
      : mode === 'day'
        ? isLocalDate(day)
          ? day
          : batch.expiryDate
        : null;
  const pendingFilled = selfFilled ? (isLocalDate(filledOn) ? filledOn : batch.filledOn) : null;
  const qty = /^\d+$/.test(quantity.trim()) ? Number(quantity) : batch.quantity;
  const keyChanged = pendingDate !== batch.expiryDate || pendingFilled !== batch.filledOn || locationId !== batch.locationId;
  const joins = keyChanged
    ? (model.rows.find(
        (r) =>
          r.batch.id !== batch.id &&
          mergeKeysEqual(r.batch, { productId: batch.productId, expiryDate: pendingDate, filledOn: pendingFilled, locationId }),
      ) ?? null)
    : null;
  const wasDate =
    !selfFilled && pendingDate !== batch.expiryDate
      ? batch.expiryDate === null
        ? t('batches.noExpiry')
        : dateByPrecision(batch.expiryDate, batch.expiryPrecision)
      : null;

  const run = async (work: () => Promise<BatchOutcome | null>) => {
    setBusy(true);
    setSaveError(null);
    try {
      const outcome = await work();
      if (outcome) onDone(outcome);
    } catch {
      // E11: the sheet stays open with its values; the sheet covers the page, so the message is here.
      setSaveError(t('toast.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const next: { quantity?: string; date?: string } = {};
      const q = Number(quantity);
      if (!/^\d+$/.test(quantity.trim()) || !Number.isInteger(q) || q < 1) next.quantity = t('batchSheet.error.quantity');

      let expiry: ExpiryAnswer | undefined;
      if (selfFilled) {
        if (!isLocalDate(filledOn)) next.date = t('batchSheet.error.date');
        else if (filledOn > today) next.date = t('batchSheet.error.future');
        else if (filledOn !== batch.filledOn) expiry = { type: 'filled', date: filledOn };
      } else if (mode === 'month') {
        if (!isYearMonth(month)) next.date = t('batchSheet.error.date');
        else if (batch.expiryPrecision !== 'month' || lastDayOfMonth(month) !== batch.expiryDate)
          expiry = { type: 'month', month };
      } else if (mode === 'day') {
        if (!isLocalDate(day)) next.date = t('batchSheet.error.date');
        else if (batch.expiryPrecision !== 'day' || day !== batch.expiryDate) expiry = { type: 'day', date: day };
      } else if (batch.expiryPrecision !== 'none') expiry = { type: 'none' };

      setErrors(next);
      if (next.quantity || next.date) return null;

      const edit: { quantity?: number; expiry?: ExpiryAnswer; locationId?: Id } = {};
      if (q !== batch.quantity) edit.quantity = q;
      if (expiry) edit.expiry = expiry;
      if (locationId !== batch.locationId) edit.locationId = locationId;
      if (Object.keys(edit).length === 0) return { message: '', groupId: null };

      const onlyMoved = edit.locationId !== undefined && edit.quantity === undefined && edit.expiry === undefined;
      const result = onlyMoved
        ? await ops.moveBatch(batch.id, locationId)
        : await ops.editBatch(batch.id, edit);
      const into = result.mergedInto !== null ? model.rows.find((r) => r.batch.id === result.mergedInto) : undefined;
      const message =
        result.mergedInto !== null
          ? t('toast.joined', { location: nameOf(locationId), date: into ? batchDateText(into, t as never) : '' })
          : onlyMoved
            ? t('toast.moved', { location: nameOf(locationId) })
            : t('toast.edited');
      return { message, groupId: result.groupId };
    });

  const refill = () =>
    run(async () => {
      const groupId = await ops.refill(batch.id, refillCount, today);
      return { message: t('toast.refilled'), groupId };
    });

  const remove = () =>
    run(async () => {
      platform.haptic('warning');
      const groupId = await ops.removeBatch(batch.id, 'discard');
      return { message: t('toast.removed', { location: nameOf(batch.locationId) }), groupId };
    });

  return (
    <form
      className="mp-item__form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {saveError && (
        <p className="mp-item__error mp-item__error--box" role="alert" data-testid="save-error">
          {saveError}
        </p>
      )}

      <Field label={t('batchSheet.quantity')} error={errors.quantity}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input"
            inputMode="numeric"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        )}
      </Field>

      {selfFilled ? (
        <Field label={t('batchSheet.filledOn')} error={errors.date}>
          {(p) => (
            <input
              {...p}
              className="mp-item__input"
              type="date"
              max={today}
              value={filledOn}
              onChange={(e) => setFilledOn(e.target.value)}
            />
          )}
        </Field>
      ) : (
        <div className="mp-item__field">
          <span className="mp-item__label">{t('batchSheet.expiry')}</span>
          <div className="mp-item__seg" role="group" aria-label={t('batchSheet.expiry')}>
            {(['month', 'day', 'none'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={mode === m ? 'on' : undefined}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {t(`batchSheet.expiryMode.${m}`)}
              </button>
            ))}
          </div>
          {mode === 'month' && (
            <input
              className="mp-item__input"
              type="month"
              aria-label={t('batchSheet.expiryMode.month')}
              value={month}
              aria-invalid={errors.date ? true : undefined}
              onChange={(e) => setMonth(e.target.value)}
            />
          )}
          {mode === 'day' && (
            <input
              className="mp-item__input"
              type="date"
              aria-label={t('batchSheet.expiryMode.day')}
              value={day}
              aria-invalid={errors.date ? true : undefined}
              onChange={(e) => setDay(e.target.value)}
            />
          )}
          {errors.date && (
            <span className="mp-item__error" role="alert">
              {errors.date}
            </span>
          )}
          {wasDate && (
            <span className="mp-item__help mp-item__num" data-testid="batch-was">
              {t('batchSheet.was', { date: wasDate })}
            </span>
          )}
        </div>
      )}

      <Field label={t('batchSheet.location')}>
        {(p) => (
          <select
            {...p}
            className="mp-item__input"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {locationName(l)}
              </option>
            ))}
          </select>
        )}
      </Field>

      {joins && (
        <div className="mp-item__older" role="status" data-testid="batch-join-preview">
          <span className="mp-item__older-title">{t('batchSheet.join.title')}</span>
          <p className="mp-item__num">
            {t('batchSheet.join.body', {
              location: nameOf(locationId),
              date: batchDateText(joins, t as never),
              a: quantityText(product, joins.batch.quantity),
              b: quantityText(product, qty),
              total: quantityText(product, joins.batch.quantity + qty),
              unit: unitName(product, joins.batch.quantity + qty),
            })}
          </p>
        </div>
      )}

      <button type="submit" className="mp-item__btn" disabled={busy} data-testid="batch-save">
        {joins ? t('batchSheet.join.save', { quantity: quantityText(product, joins.batch.quantity + qty) }) : t('batchSheet.save')}
      </button>

      {selfFilled && (
        <section className="mp-item__field" aria-label={t('batchSheet.refill.title')}>
          <span className="mp-item__label">{t('batchSheet.refill.title')}</span>
          <div className="mp-item__inline">
            <Stepper
              value={refillCount}
              min={1}
              max={batch.quantity}
              onChange={setRefillCount}
              label={t('batchSheet.refill.count')}
              decrementLabel={t('use.stepper.less')}
              incrementLabel={t('use.stepper.more')}
            />
            <button
              type="button"
              className="mp-item__btn mp-item__btn--tonal mp-item__grow"
              disabled={busy}
              onClick={() => void refill()}
              data-testid="batch-refill"
            >
              {t('batchSheet.refill.action')}
            </button>
          </div>
        </section>
      )}

      {confirmRemove ? (
        <div className="mp-item__confirm" role="alertdialog" aria-label={t('batchSheet.remove.action')}>
          <p>{t('batchSheet.remove.confirm', { quantity: quantityText(product, batch.quantity) })}</p>
          <div className="mp-item__inline">
            <button
              type="button"
              className="mp-item__btn mp-item__btn--tonal mp-item__grow"
              onClick={() => setConfirmRemove(false)}
            >
              {t('batchSheet.remove.keep')}
            </button>
            <button
              type="button"
              className="mp-item__btn mp-item__btn--danger mp-item__grow"
              disabled={busy}
              onClick={() => void remove()}
              data-testid="batch-remove-yes"
            >
              {t('batchSheet.remove.yes')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="mp-item__btn mp-item__btn--text mp-item__btn--danger-text"
          onClick={() => setConfirmRemove(true)}
          data-testid="batch-remove"
        >
          {t('batchSheet.remove.action')}
        </button>
      )}
    </form>
  );
}
