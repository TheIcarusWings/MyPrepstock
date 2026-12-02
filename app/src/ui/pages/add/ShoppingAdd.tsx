// SPDX-License-Identifier: GPL-3.0-only
// The add flow opened for a shopping line (docs/design/shopping-list.md SL 8, artboards 137 and 138):
// the queue ("2 of 5"), which line a scanned product belongs to (`shopping=queue`), and Saved's
// part: "Off your shopping list", the expired batch taken out of stock with Undo, and "Next: <name>",
// "Scan the next one", "Finish later". Rendered only when the add carries `shopping`, so a plain add
// never reads the list.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { ShoppingLine } from '../../../domain/shopping';
import { formatDate, formatNumber } from '../../../i18n/format';
import { shoppingPath } from '../../../routes';
import { UndoToast } from '../../components/UndoToast';
import { useCategories, useInventory } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import { useShoppingList, useShoppingMeta } from '../../hooks/useShopping';
import { addPathForLine, queueLines, queueScanPath } from '../shopping/queue';
import { useLineText } from '../shopping/text';

/** What the save did to the line (data/operations/shopping `ClearedLine`). */
export interface ClearedLine {
  removedGroupId: string | null;
  removed: Array<{ quantity: number; expiryDate: string | null }>;
  kept: Array<{ quantity: number; expiryDate: string | null }>;
}

export interface QueueInfo {
  /** The ticked lines still to add, in shop order. */
  lines: ShoppingLine[];
  /** "2 of 5": the queue's size when it started. */
  total: number;
  name(line: ShoppingLine): string;
}

/** Reads the list while the add is for a shopping line and hands the queue to the flow. */
export function ShoppingQueueBridge({ onQueue }: { onQueue(info: QueueInfo): void }) {
  const inventory = useInventory();
  const categories = useCategories();
  const list = useShoppingList();
  const meta = useShoppingMeta();
  const text = useLineText({ products: inventory?.products, categories, locations: inventory?.locations, settings: inventory?.settings });
  const latest = useRef(onQueue);
  latest.current = onQueue;
  const info = useMemo(() => {
    if (!list || !categories || !meta) return null;
    const lines = queueLines(list.lines, categories, text.name);
    return { lines, total: Math.max(meta.queueTotal ?? 0, lines.length), name: text.name };
  }, [list, categories, meta, text]);
  useEffect(() => {
    if (info) latest.current(info);
  }, [info]);
  return null;
}

/** The line a saved product clears: the line of the address, or a ticked line of that product (`queue`). */
export function lineForSave(shopping: string, productId: string | null, queue: QueueInfo | null): string | null {
  if (shopping !== 'queue') return shopping;
  if (!productId || !queue) return null;
  return queue.lines.find((l) => l.productId === productId)?.id ?? null;
}

export interface ShoppingSavedProps {
  cleared: ClearedLine | null;
  lineId: string | null;
  queue: QueueInfo | null;
  unitName(count: number): string;
  onGo(path: string): void;
  toastHost?: HTMLElement | null;
}

/** Saved's notice and actions for a shopping line (artboard 138). */
export function useShoppingSaved(props: ShoppingSavedProps): { notice: JSX.Element | null; actions: JSX.Element; toast: JSX.Element | null } {
  const { t } = useTranslation('shopping');
  const { t: tc } = useTranslation('common');
  const ops = useOperations();
  const [toast, setToast] = useState<number | null>(null);
  const { cleared, queue, lineId } = props;
  const removed = cleared?.removed ?? [];
  useEffect(() => {
    if (cleared?.removedGroupId) setToast(Date.now());
  }, [cleared?.removedGroupId]);

  const next = queue?.lines.find((l) => l.id !== lineId) ?? null;
  const first = removed[0];
  const kept = cleared?.kept[0];
  const notice = lineId ? (
    <div className="mp-add__shophint" role="status" data-testid="saved-shopping">
      <p>{first?.expiryDate ? t('bought.removedOld', { date: formatDate(first.expiryDate) }) : t('bought.cleared')}</p>
      {kept?.expiryDate && removed.length === 0 && (
        <p>{t('bought.keptOld', { quantity: props.unitName(kept.quantity), date: formatDate(kept.expiryDate) })}</p>
      )}
    </div>
  ) : null;
  const actions = (
    <>
      {next && (
        <button type="button" className="mp-add__btn" onClick={() => props.onGo(addPathForLine(next))} data-testid="saved-shopping-next">
          {t('bought.next', { name: queue?.name(next) ?? '' })}
        </button>
      )}
      {next && (
        <button type="button" className="mp-add__btn mp-add__btn--tonal" onClick={() => props.onGo(queueScanPath())} data-testid="saved-shopping-scan">
          {t('bought.scanNext')}
        </button>
      )}
      <button type="button" className="mp-add__btn mp-add__btn--text" onClick={() => props.onGo(shoppingPath())} data-testid="saved-shopping-later">
        {t(next ? 'bought.later' : 'detail.done')}
      </button>
    </>
  );
  const total = removed.reduce((s, r) => s + r.quantity, 0);
  const node =
    toast && cleared?.removedGroupId ? (
      <UndoToast
        key={toast}
        message={t('toast.removedExpired', { quantity: props.unitName(total) || formatNumber(total) })}
        actionLabel={tc('actions.undo')}
        onAction={() => {
          void ops.undo(cleared.removedGroupId as string).catch(() => undefined);
          setToast(null);
        }}
        onDismiss={() => setToast(null)}
      />
    ) : null;
  return { notice, actions, toast: node && props.toastHost ? createPortal(node, props.toastHost) : node };
}
