// SPDX-License-Identifier: GPL-3.0-only
// The Expiring tab (docs/architecture.md 19 T11; artboard Expiring). Batches by urgency in the
// sections of the configured thresholds, or all batches oldest first (8.5); swipe or press-and-hold
// actions on the whole batch (8.13) with an Undo toast; S6 when there is nothing to act on.
// Loaded lazily by ExpiringPage. Everything works with no network.
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react';
import { Fragment, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Id } from '../../../domain/types';
import { formatDate, formatNumber, formatQuantity } from '../../../i18n/format';
import { addBatchPath, inventoryItemPath, ROUTES } from '../../../routes';
import { UndoToast } from '../../components/UndoToast';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { useSettings } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import { useDueList, type DueEntry } from '../../hooks/useReadiness';
import { getAppMode } from '../../theme/mode';
import { displayName, volumeText } from '../inventory/names';
import { ActionMenu } from './ActionMenu';
import { ExpiringRow } from './ExpiringRow';
import { ExpIcon } from './icons';
import {
  buildSections,
  nextDueDate,
  productTotals,
  type OrderMode,
  type RowAction,
  type Section,
} from './model';
import './expiring.css';

/** What Undo does for the toast that is up; `null` = a plain notice. */
type UndoTarget =
  | { kind: 'group'; groupId: Id }
  | { kind: 'snooze'; batchId: Id; previousSnoozedUntil: string | null };

interface ToastState {
  id: number;
  message: string;
  undo: UndoTarget | null;
}

export default function ExpiringScreen() {
  const { t } = useTranslation('expiring');
  const { t: tc } = useTranslation();
  const mode = getAppMode();
  const router = useIonRouter();
  const ops = useOperations();
  const due = useDueList();
  const settings = useSettings();

  const [order, setOrder] = useState<OrderMode>('urgency');
  const [revealed, setRevealed] = useState<Id | null>(null);
  const [menu, setMenu] = useState<Id | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastSeq = useRef(0);
  const busy = useRef(false);

  const showToast = useCallback((message: string, undo: UndoTarget | null) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, message, undo });
  }, []);

  const thresholds = settings?.alertThresholds;
  const sections = useMemo(
    () => (due && thresholds ? buildSections(due, thresholds) : []),
    [due, thresholds],
  );
  const totals = useMemo(() => (due ? productTotals(due) : new Map<Id, number>()), [due]);
  const entryById = useMemo(
    () => new Map((due?.entries ?? []).map((e) => [e.batch.id, e])),
    [due],
  );

  const rowName = (entry: DueEntry) =>
    entry.product.kind === 'waterContainer'
      ? t('row.selfFilled', { name: entry.product.name })
      : entry.product.name;

  const act = useCallback(
    async (entry: DueEntry, action: RowAction) => {
      if (busy.current) return;
      busy.current = true;
      setMenu(null);
      setRevealed(null);
      const { batch, product } = entry;
      const quantity = formatNumber(batch.quantity);
      const name = product.name;
      try {
        const result = await ops.expiringAction(batch.id, action);
        const undo: UndoTarget =
          result.kind === 'group'
            ? { kind: 'group', groupId: result.groupId }
            : {
                kind: 'snooze',
                batchId: result.batchId,
                previousSnoozedUntil: result.previousSnoozedUntil,
              };
        const message =
          action === 'used'
            ? t('toast.used', { quantity, name })
            : action === 'replaced'
              ? t('toast.replaced', { quantity, name })
              : action === 'donate'
                ? t('toast.donated', { quantity, name })
                : action === 'refilled'
                  ? t('toast.refilled', { name })
                  : t('toast.snoozed', { name });
        showToast(message, undo);
        // Replaced: the add flow opens for the same product so the new stock gets its date.
        if (action === 'replaced') router.push(addBatchPath(product.id));
      } catch {
        showToast(t('toast.failed'), null);
      } finally {
        busy.current = false;
      }
    },
    [ops, router, showToast, t],
  );

  const undo = async (target: UndoTarget) => {
    setToast(null);
    try {
      if (target.kind === 'group') {
        const result = await ops.undo(target.groupId);
        if (!result.ok) showToast(t('toast.undoFailed'), null); // E6
      } else {
        const ok = await ops.undoSnooze(target.batchId, target.previousSnoozedUntil);
        if (!ok) showToast(t('toast.undoFailed'), null);
      }
    } catch {
      showToast(t('toast.undoFailed'), null);
    }
  };

  const open = useCallback((path: string) => router.push(path), [router]);
  const system = settings?.unitSystem ?? 'metric';
  const months = settings?.waterRotationMonths ?? 6;

  const detailOf = (entry: DueEntry): { detail: string; fill: string | null } => {
    const { batch, product, location } = entry;
    const place = location ? displayName('locations', location) : '';
    const unit = (n: number) => formatQuantity(n, product.unit, product.unitLabel);
    if (product.kind === 'waterContainer') {
      const parts = [unit(batch.quantity)];
      if (product.volumeMl !== null) parts.push(volumeText(product.volumeMl * batch.quantity, system));
      if (place) parts.push(place);
      const fill =
        batch.filledOn !== null
          ? t('row.filled', { date: formatDate(batch.filledOn), months })
          : null;
      return { detail: parts.join(' · '), fill };
    }
    const total = totals.get(product.id) ?? batch.quantity;
    const amount =
      total > batch.quantity
        ? t('row.ofTotal', { quantity: formatNumber(batch.quantity), total: unit(total) })
        : unit(batch.quantity);
    return { detail: place ? `${amount} · ${place}` : amount, fill: null };
  };

  const renderRow = (entry: DueEntry) => {
    const { detail, fill } = detailOf(entry);
    const selfFilled = entry.product.kind === 'waterContainer';
    return (
      <ExpiringRow
        key={entry.batch.id}
        entry={entry}
        name={rowName(entry)}
        detail={detail}
        fillLine={fill}
        selfFilled={selfFilled}
        revealed={revealed === entry.batch.id}
        onReveal={(openRow) => setRevealed(openRow ? entry.batch.id : null)}
        onAct={(action) => void act(entry, action)}
        onMenu={() => setMenu(entry.batch.id)}
        onOpen={open}
        path={inventoryItemPath(entry.product.id)}
      />
    );
  };

  const sectionTitle = (section: Section) =>
    section.id === 'expired'
      ? t('section.expired')
      : section.id === 'later'
        ? t('section.later')
        : t('section.within', { days: section.days ?? 0 });

  const toAct = due?.summary.toAct ?? 0;
  const hasBatches = (due?.entries.length ?? 0) > 0;
  const showEmpty = due !== undefined && (!hasBatches || (order === 'urgency' && toAct === 0));
  const hintAfter = sections.some((s) => s.id === 'd7') ? 'd7' : sections[0]?.id;
  const next = due ? nextDueDate(due) : null;
  const menuEntry = menu === null ? undefined : entryById.get(menu);

  const title = t('title');
  const bell = (
    <IonButtons slot="end">
      <IonButton
        onClick={() => router.push(ROUTES.settingsReminders)}
        aria-label={t('reminders.a11y')}
        data-testid="expiring-reminders"
      >
        <ExpIcon name="bell" size={23} />
      </IonButton>
    </IonButtons>
  );

  return (
    <IonPage data-testid="page-expiring" className="mp-exp">
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{title}</IonTitle>
          {bell}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen onClick={() => setRevealed(null)}>
        {mode === 'ios' && (
          <IonHeader collapse="condense">
            <IonToolbar>
              <IonTitle size="large">{title}</IonTitle>
            </IonToolbar>
          </IonHeader>
        )}

        {due && settings && (
          <>
            {toAct > 0 && (
              <p className="mp-exp-count mp-num" data-testid="expiring-count">
                {t('header', { count: toAct, days: settings.alertThresholds[0].days })}
              </p>
            )}

            {hasBatches && (
              <div className="mp-exp-seg" role="group" aria-label={t('order.a11y')}>
                {(['urgency', 'oldest'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={order === o ? 'on' : undefined}
                    aria-pressed={order === o}
                    data-testid={`order-${o}`}
                    onClick={() => setOrder(o)}
                  >
                    {t(`order.${o}`)}
                  </button>
                ))}
              </div>
            )}

            {showEmpty ? (
              <div className="mp-exp-empty" data-testid="expiring-empty">
                <ImageSlot id="cans" size="empty" decorative photo="clipboard" />
                <h2 className="mp-exp-empty-title">{t('empty.title')}</h2>
                {next && <p className="mp-exp-empty-text">{t('empty.next', { date: formatDate(next) })}</p>}
              </div>
            ) : order === 'urgency' ? (
              <>
                {sections.map((section) => (
                  <Fragment key={section.id}>
                    <h2 className="mp-exp-sec" data-testid={`section-${section.id}`}>
                      <span>{sectionTitle(section)}</span>
                      {section.id !== 'later' && (
                        <span className="mp-num mp-exp-sum">{section.entries.length}</span>
                      )}
                    </h2>
                    <ul className="mp-exp-grp">{section.entries.map(renderRow)}</ul>
                    {hintAfter === section.id && <p className="mp-exp-foot">{t('hint')}</p>}
                  </Fragment>
                ))}
                <p className="mp-exp-foot">{t('foot')}</p>
              </>
            ) : (
              <>
                <h2 className="mp-exp-sec" data-testid="section-oldest">
                  <span>{t('section.oldest')}</span>
                  <span className="mp-num mp-exp-sum">{due.entries.length}</span>
                </h2>
                <ul className="mp-exp-grp">{due.entries.map(renderRow)}</ul>
                <p className="mp-exp-foot">{t('hint')}</p>
                <p className="mp-exp-foot">{t('foot')}</p>
              </>
            )}
            <div className="mp-exp-end" />
          </>
        )}
      </IonContent>

      {menuEntry && (
        <ActionMenu
          name={rowName(menuEntry)}
          selfFilled={menuEntry.product.kind === 'waterContainer'}
          onAct={(action) => void act(menuEntry, action)}
          onClose={() => setMenu(null)}
        />
      )}

      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.undo ? tc('actions.undo') : undefined}
          onAction={toast.undo ? () => void undo(toast.undo as UndoTarget) : undefined}
          onDismiss={() => setToast(null)}
        />
      )}
    </IonPage>
  );
}
