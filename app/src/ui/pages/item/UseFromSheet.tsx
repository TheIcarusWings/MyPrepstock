// SPDX-License-Identifier: GPL-3.0-only
// "Use from which batch?" (docs/design/label-check.md §6.2; canvas artboard 62): the live batches in
// use order, the first tagged "Use first"; choosing a later one says which older batch stays in
// stock; the stepper stops at the chosen batch's quantity. The choice is not remembered: every
// opening starts on the oldest batch.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Id, Location } from '../../../domain/types';
import { Stepper } from '../../components/Stepper';
import { batchDateText } from './BatchList';
import { locationName, quantityText, unitName } from './format';
import type { ItemModel } from './model';

export function UseFromSheet({
  open,
  model,
  locations,
  busy,
  onClose,
  onUse,
}: {
  open: boolean;
  model: ItemModel;
  locations: readonly Location[];
  busy: boolean;
  onClose(): void;
  onUse(batchId: Id, n: number): void;
}) {
  const { t: tt } = useTranslation('item');
  const t = tt as unknown as (key: string, o?: Record<string, unknown>) => string;
  const { t: tc } = useTranslation();
  const { rows, product } = model;
  const [chosen, setChosen] = useState<Id | null>(null);
  const [amount, setAmount] = useState(1);
  const titleId = useId();

  // Not remembered (§6.2): each opening starts on the oldest batch with one unit.
  useEffect(() => {
    if (open) {
      setChosen(rows[0]?.batch.id ?? null);
      setAmount(1);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const row = rows.find((r) => r.batch.id === chosen) ?? rows[0];
  const first = rows[0];
  const place = (id: Id) => {
    const l = locations.find((x) => x.id === id);
    return l ? locationName(l) : '';
  };
  const max = row?.batch.quantity ?? 1;
  const n = Math.min(Math.max(amount, 1), max);

  return (
    <IonModal
      isOpen={open}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="mp-item-sheet"
      aria-labelledby={titleId}
      data-testid="use-from-sheet"
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{tc('actions.cancel')}</IonButton>
          </IonButtons>
          <IonTitle id={titleId}>{t('use.sheet.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {row && first && (
          <div className="mp-item__form mp-item__usefrom">
            <p className="mp-item__help">{t('use.sheet.hint')}</p>
            <div className="mp-item__grp mp-item__grp--flat" role="radiogroup" aria-label={t('use.sheet.group')}>
              {rows.map((r, index) => {
                const on = r.batch.id === row.batch.id;
                return (
                  <button
                    key={r.batch.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`mp-item__row mp-item__row--radio${on ? ' on' : ''}`}
                    onClick={() => {
                      setChosen(r.batch.id);
                      setAmount((a) => Math.min(a, r.batch.quantity));
                    }}
                    data-testid="use-from-option"
                  >
                    <span className="mp-item__radio" aria-hidden="true" />
                    <span className="mp-item__g">
                      <span className="mp-item__batch-head">
                        <span className="mp-item__num mp-item__batch-date">{batchDateText(r, t)}</span>
                        {index === 0 && <span className="mp-item__badge">{t('batches.useFirst')}</span>}
                      </span>
                      <span className="mp-item__d mp-item__num">
                        {quantityText(product, r.batch.quantity)} · {place(r.batch.locationId)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {row.batch.id !== first.batch.id && (
              <div className="mp-item__older" role="note" data-testid="use-from-older">
                <span className="mp-item__older-title">{t('use.sheet.older.title')}</span>
                <p>
                  {t('use.sheet.older.body', {
                    date: batchDateText(first, t),
                    unit: unitName(product, first.batch.quantity),
                    location: place(first.batch.locationId),
                  })}
                </p>
              </div>
            )}
            <div className="mp-item__use-row">
              <Stepper
                value={n}
                min={1}
                max={max}
                onChange={setAmount}
                label={t('use.sheet.stepper', { max })}
                decrementLabel={t('use.stepper.less')}
                incrementLabel={t('use.stepper.more')}
              />
              <button
                type="button"
                className="mp-item__btn"
                disabled={busy}
                onClick={() => onUse(row.batch.id, n)}
                data-testid="use-from-confirm"
              >
                {t('use.sheet.action', { quantity: quantityText(product, n, 'object'), date: batchDateText(row, t) })}
              </button>
            </div>
          </div>
        )}
      </IonContent>
    </IonModal>
  );
}
