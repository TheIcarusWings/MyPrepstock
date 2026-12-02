// SPDX-License-Identifier: GPL-3.0-only
// Item detail (docs/architecture.md 19 T10; artboards Item-Detail and Item-Detail-Undo). Reads the
// product, its batches in use order and its History live (11.1), and writes only through the
// operations (11.3): "Use 1 bottle" is `useStock`, Undo is `undo`. Render it inside an IonPage.
import { IonButton, IonButtons, IonContent, IonHeader, IonToolbar } from '@ionic/react';
import { lazy, Suspense, useCallback, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { withNamespaces } from '../../../i18n';
import { liveBags } from '../../../domain/bag';
import { isCheckRole, needsCheck } from '../../../domain/labelCheck';
import { locationName } from './format';
import { useTranslation } from 'react-i18next';
import { formatDate, formatNumber } from '../../../i18n/format';
import type { Batch, Id } from '../../../domain/types';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { productIllustration } from '../../illustrations/registry';
import { announceDeletedItem } from '../../components/DeletedItemToast';
import { UndoToast } from '../../components/UndoToast';
import { Icon } from '../../components/Icon';
import { MoreMenu } from '../essentials/MoreMenu';
import { useInventory } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import { useOrder, useProduct } from '../../hooks/useProduct';
import { useReconcile } from '../../hooks/useReconcile';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { getAppMode } from '../../theme/mode';
import { BatchList } from './BatchList';
import { BatchSheet, type BatchOutcome } from './BatchSheet';
import { DetailsGroup } from './DetailsGroup';
import { EditProductSheet, type EditFocus } from './EditProductSheet';
import type { MissingDetail } from '../../../domain/product';
import { categoryName, dateByPrecision, quantityText, unitName } from './format';
import { HistoryGroup } from './HistoryGroup';
import { LabelSection } from './LabelSection';
import { UseFromSheet } from './UseFromSheet';
import { ItemIcon } from './icons';
import { buildItemModel } from './model';
import { ItemTiles, type WasValues } from './ItemTiles';
import { SuggestionCard } from './SuggestionCard';
import { UseCard } from './UseCard';
import './ItemPage.css';

const MoveSheet = lazy(() => withNamespaces(['settings'], () => import('../settings/MoveSheet')));

export interface ItemDetailProps {
  productId: Id;
  onBack(): void;
  /** Opens the add flow as `known` for this product (routes.ts `addBatchPath`). */
  onAddBatch(productId: Id): void;
  onOpenProduct(productId: Id): void;
  /**
   * The item was deleted from the Edit sheet: leave the screen (phone: back to Inventory; desktop:
   * close the pane). The "Deleted <name>" toast with Undo is announced here, before this is called,
   * and shown by the Inventory screen.
   */
  onDeleted(): void;
  /**
   * The desktop detail pane (docs/design/desktop-web.md §4.2 rule 5): Close instead of Back, the
   * title is an `<h2>` that takes focus, and the keyboard shortcuts reach Edit and Use.
   */
  pane?: {
    closeLabel: string;
    headingRef?: Ref<HTMLHeadingElement>;
    actionsRef?: Ref<ItemDetailActions>;
  };
}

/** What the desktop shortcuts `E` and `U` do on the open item. */
export interface ItemDetailActions {
  edit(): void;
  useOne(): void;
}

interface ToastState {
  id: number;
  message: string;
  /** The History group Undo restores; `null` = a plain notice. */
  groupId: Id | null;
  /** Quantities before a "Use", shown as "was ..." on the tiles while the toast is up. */
  was: WasValues | null;
}

export function ItemDetail({ productId, onBack, onAddBatch, onOpenProduct, onDeleted, pane }: ItemDetailProps) {
  const { t } = useTranslation('item');
  const { t: tc } = useTranslation();
  const mode = getAppMode();
  const ops = useOperations();
  const { platform, off } = useServices();
  const today = useToday();
  const product = useProduct(productId);
  const order = useOrder(productId);
  const inventory = useInventory();
  const reconcile = useReconcile();
  /** Set once the item is deleted: the screen shows its empty frame (never "not here any more") while it leaves. */
  const [leaving, setLeaving] = useState(false);
  const deleting = useRef(false);

  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  /** The field Edit opens on when it was opened from "Not counted". */
  const [editFocus, setEditFocus] = useState<EditFocus | null>(null);
  // The batch being edited, as it was when its row was tapped: the sheet keeps its values even if
  // the batch changes underneath it.
  const [editing, setEditing] = useState<Batch | null>(null);
  /** Go-bag G 8.6: the batch of "Move to a bag…". */
  const [moving, setMoving] = useState<Id | null>(null);
  /** label-check.md §6.2: the "Use from another batch" sheet. */
  const [useFrom, setUseFrom] = useState(false);
  /** docs/design/shopping-list.md SL 4 entry 3 (artboard 131): More, with "Add to shopping list". */
  const [moreOpen, setMoreOpen] = useState(false);
  const toastSeq = useRef(0);

  const showToast = useCallback((next: Omit<ToastState, 'id'>) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, ...next });
  }, []);

  const category =
    product && inventory ? inventory.categories.find((c) => c.id === product.product.categoryId) : undefined;

  const model = useMemo(
    () =>
      product && order && inventory && category
        ? buildItemModel({
            product: product.product,
            order,
            category,
            settings: inventory.settings,
            household: inventory.household,
            pets: inventory.pets,
            today,
          })
        : null,
    [product, order, inventory, category, today],
  );

  // Desktop shortcuts (E, U): the latest `use` is read through a ref, so the handle stays stable.
  const useLatest = useRef<() => void>(() => undefined);
  useImperativeHandle(
    pane?.actionsRef,
    () => ({
      edit: () => setEditOpen(true),
      useOne: () => useLatest.current(),
    }),
    [],
  );

  const header = pane ? (
    <IonHeader className={`mp-item__header mp-item__header--${mode} mp-item__header--pane`} translucent={false}>
      <IonToolbar>
        {product && (
          <IonButtons slot="start">
            <IonButton
              onClick={() => setMoreOpen(true)}
              aria-label={t('actions.more')}
              data-testid="item-more"
            >
              <Icon name="more" size={22} />
            </IonButton>
            <IonButton
              onClick={() => setEditOpen(true)}
              aria-label={t('header.edit.a11y')}
              data-testid="item-edit"
            >
              {t('header.edit.label')}
              <kbd className="mp-key" aria-hidden="true">E</kbd>
            </IonButton>
          </IonButtons>
        )}
        <IonButtons slot="end">
          <IonButton onClick={onBack} aria-label={pane.closeLabel} data-testid="item-close">
            <ItemIcon name="close" size={22} />
          </IonButton>
        </IonButtons>
      </IonToolbar>
    </IonHeader>
  ) : (
    <IonHeader className={`mp-item__header mp-item__header--${mode}`} translucent={false}>
      <IonToolbar>
        <IonButtons slot="start">
          <IonButton onClick={onBack} aria-label={t('header.back.a11y')} data-testid="item-back">
            <ItemIcon name={mode === 'ios' ? 'back' : 'arrowBack'} size={mode === 'ios' ? 22 : 24} />
            {mode === 'ios' && <span>{t('header.back.label')}</span>}
          </IonButton>
        </IonButtons>
        {product && (
          <IonButtons slot="end">
            <IonButton
              onClick={() => setMoreOpen(true)}
              aria-label={t('actions.more')}
              data-testid="item-more"
            >
              <Icon name="more" size={22} />
            </IonButton>
            <IonButton
              onClick={() => {
                setEditFocus(null);
                setEditOpen(true);
              }}
              aria-label={t('header.edit.a11y')}
              data-testid="item-edit"
            >
              {t('header.edit.label')}
            </IonButton>
          </IonButtons>
        )}
      </IonToolbar>
    </IonHeader>
  );

  // Loading: the frame with no numbers (11.1 rule 6).
  if (leaving || product === undefined || order === undefined || !inventory || (product && !model)) {
    return (
      <>
        {header}
        <IonContent className="mp-item__content" data-testid="item-loading" />
      </>
    );
  }

  if (product === null || model === null) {
    return (
      <>
        {header}
        <IonContent className="mp-item__content" data-testid="item-not-found">
          <div className="mp-item__missing">
            <h1>{t('notFound.title')}</h1>
            <p>{t('notFound.body')}</p>
            <button type="button" className="mp-item__btn" onClick={onBack}>
              {t('notFound.action')}
            </button>
          </div>
        </IonContent>
      </>
    );
  }

  const { settings, locations, categories, products } = inventory;
  const p = model.product;
  const system = settings.unitSystem;

  const subtitleParts = [categoryName(model.category)];
  subtitleParts.push(
    model.role === 'water' && p.kind === 'standard' && p.unit === 'bottle'
      ? t('subtitle.sealed', { unit: unitName(p, 1) })
      : unitName(p, 1),
  );
  if (model.role === 'food' && model.perUnit !== null)
    subtitleParts.push(t('subtitle.kcalEach', { kcal: formatNumber(model.perUnit) }));

  const fail = () => showToast({ message: t('toast.saveFailed'), groupId: null, was: null });
  const batchDate = (b: Batch): string =>
    b.filledOn !== null ? t('batches.filledShort', { date: formatDate(b.filledOn) }) : b.expiryDate === null ? t('batches.noExpiry') : dateByPrecision(b.expiryDate, b.expiryPrecision);

  const use = async () => {
    if (busy || model.total < 1) return;
    const n = Math.min(Math.max(amount, 1), model.total);
    const was: WasValues = { total: model.total, counted: model.counted };
    setBusy(true);
    try {
      const groupId = await ops.useStock(p.id, n);
      showToast({
        message: t('toast.used', { quantity: formatNumber(n), name: p.name }),
        groupId,
        was,
      });
    } catch {
      fail();
    } finally {
      setBusy(false);
    }
  };

  useLatest.current = () => {
    setAmount(1);
    void (async () => {
      if (busy || model.total < 1) return;
      const was: WasValues = { total: model.total, counted: model.counted };
      setBusy(true);
      try {
        const groupId = await ops.useStock(p.id, 1);
        showToast({ message: t('toast.used', { quantity: formatNumber(1), name: p.name }), groupId, was });
      } catch {
        fail();
      } finally {
        setBusy(false);
      }
    })();
  };

  /** §6.2: one tap on a batch row's "Use", or the sheet's choice: exactly that batch, with Undo. */
  const takeFromBatch = async (batchId: Id, n: number) => {
    if (busy) return;
    const row = model.rows.find((r) => r.batch.id === batchId);
    if (!row) return;
    const was: WasValues = { total: model.total, counted: model.counted };
    setBusy(true);
    try {
      const groupId = await ops.useStock(p.id, n, { batchId });
      showToast({
        message: t('toast.usedFrom', { quantity: quantityText(p, n), date: batchDate(row.batch) }),
        groupId,
        was,
      });
    } catch {
      fail();
    } finally {
      setBusy(false);
    }
  };

  const undo = async (groupId: Id) => {
    try {
      const result = await ops.undo(groupId);
      if (result.ok) setToast(null);
      else showToast({ message: t('toast.undoFailed'), groupId: null, was: null }); // E6
    } catch {
      fail();
    }
  };

  const FOCUS: Record<MissingDetail, EditFocus> = { mass: 'massG', volume: 'volumeMl', kcal: 'kcalPerUnit' };
  const fix = (missing: MissingDetail) => {
    setEditFocus(FOCUS[missing]);
    setEditOpen(true);
  };

  // Delete: the Edit sheet closes first (Ionic must dismiss it while this screen is still there),
  // then the item is deleted and the screen leaves. The close is awaited through the sheet's own
  // dismissal, with a timer as a fallback.
  const deleteAfterClose = async () => {
    if (!deleting.current) return;
    deleting.current = false;
    try {
      platform.haptic('warning');
      const groupId = await ops.deleteProduct(p.id);
      setLeaving(true);
      announceDeletedItem({
        message: t('toast.deleted', { name: p.name }),
        groupId,
        undoFailedMessage: t('toast.undoFailed'),
      });
      // §10.3.4: the item's reminders are cancelled by the next reconcile; do not wait for the 2 s top-up.
      void reconcile('dataChange');
      onDeleted();
    } catch {
      fail(); // E11
    }
  };
  const askDelete = () => {
    deleting.current = true;
    setEditOpen(false);
    setTimeout(() => void deleteAfterClose(), 600);
  };

  const onBatchDone = (outcome: BatchOutcome) => {
    setEditing(null);
    if (outcome.message !== '')
      showToast({ message: outcome.message, groupId: outcome.groupId, was: null });
  };

  return (
    <>
      {header}
      <IonContent className="mp-item__content" data-testid="item-content">
        <div className={`mp-item mp-item--${mode}`}>
          <div className="mp-item__head">
            <ImageSlot
              id={productIllustration(p, model.category)}
              size={pane ? 'tileL' : 'tile'}
              photo
              decorative
            />
            <div className="mp-item__titles">
              {pane ? (
                <h2 className="mp-item__title" tabIndex={-1} ref={pane.headingRef} data-testid="pane-heading">
                  {p.name}
                </h2>
              ) : (
                <h1 className="mp-item__title">{p.name}</h1>
              )}
              <p className="mp-item__subtitle">{subtitleParts.join(' · ')}</p>
            </div>
          </div>

          <ItemTiles model={model} system={system} was={toast?.was ?? null} onFix={fix} />

          {p.suggestionState === 'available' && <SuggestionCard product={p} system={system} />}

          {model.total >= 1 && (
            <UseCard
              model={model}
              settings={settings}
              locations={locations}
              amount={amount}
              busy={busy}
              onAmount={setAmount}
              onUse={() => void use()}
              onUseFromAnother={model.rows.length > 1 ? () => setUseFrom(true) : undefined}
            />
          )}

          <BatchList
            model={model}
            locations={locations}
            system={system}
            onEdit={(id) => setEditing(model.rows.find((r) => r.batch.id === id)?.batch ?? null)}
            onAdd={() => onAddBatch(p.id)}
            onUseOne={(id) => void takeFromBatch(id, 1)}
            busy={busy}
            today={today}
          />

          <DetailsGroup
            model={model}
            settings={settings}
            locations={locations}
            attribution={off.attribution}
            onOpenAttribution={(url) => void platform.openExternal(url)}
            onFix={fix}
            notChecked={needsCheck(p, model.role)}
            label={
              isCheckRole(model.role) && p.kind !== 'waterContainer' ? (
                <LabelSection
                  product={p}
                  role={model.role}
                  system={system}
                  onOpenExternal={(url) => void platform.openExternal(url)}
                  onFailed={fail}
                />
              ) : undefined
            }
          />

          <HistoryGroup events={product.events} product={p} locations={locations} />
        </div>
      </IonContent>

      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.groupId !== null ? tc('actions.undo') : undefined}
          onAction={toast.groupId !== null ? () => void undo(toast.groupId as Id) : undefined}
          onDismiss={() => setToast(null)}
        />
      )}

      {moreOpen && (
        <MoreMenu
          title={t('actions.menu', { name: p.name })}
          cancelLabel={t('actions.cancel')}
          onClose={() => setMoreOpen(false)}
          actions={[
            {
              id: 'add-to-list',
              label: t('actions.addToList'),
              run: () =>
                void ops
                  .addProduct({ productId: p.id })
                  .then(() => showToast({ message: t('actions.added'), groupId: null, was: null }))
                  .catch(() => showToast({ message: t('toast.saveFailed'), groupId: null, was: null })),
            },
            { id: 'add-batch', label: t('actions.addBatch'), run: () => onAddBatch(p.id) },
            {
              id: 'edit',
              label: t('actions.edit'),
              run: () => {
                setEditFocus(null);
                setEditOpen(true);
              },
            },
          ]}
        />
      )}

      <EditProductSheet
        open={editOpen}
        product={p}
        categories={categories}
        locations={locations}
        products={products}
        settings={settings}
        focus={editFocus}
        onClose={() => {
          setEditOpen(false);
          void deleteAfterClose();
        }}
        onSaved={() => setEditOpen(false)}
        stock={{ batches: model.rows.length, quantity: quantityText(p, model.total) }}
        onDelete={askDelete}
        onOpenProduct={(id) => {
          setEditOpen(false);
          onOpenProduct(id);
        }}
      />

      <UseFromSheet
        open={useFrom}
        model={model}
        locations={locations}
        busy={busy}
        onClose={() => setUseFrom(false)}
        onUse={(batchId, n) => {
          setUseFrom(false);
          void takeFromBatch(batchId, n);
        }}
      />

      <BatchSheet
        batch={editing}
        model={model}
        locations={locations}
        today={today}
        onClose={() => setEditing(null)}
        onDone={onBatchDone}
        onMoveToBag={(batchId) => {
          setEditing(null);
          setMoving(batchId);
        }}
      />
      {moving && inventory && (() => {
        const from = inventory.batches.find((b) => b.id === moving)?.locationId;
        const bag = liveBags(inventory.locations).find((l) => l.id !== from);
        return bag ? (
          <Suspense fallback={null}>
            <MoveSheet
              bagId={bag.id}
              preselectBatchId={moving}
              onClose={() => setMoving(null)}
              onMoved={(groupId, count, into) => {
                setMoving(null);
                const place = inventory.locations.find((l) => l.id === into);
                showToast({ message: tc('bag.moved', { count, bag: place ? locationName(place) : '' }), groupId, was: null });
              }}
            />
          </Suspense>
        ) : null;
      })()}
    </>
  );
}
