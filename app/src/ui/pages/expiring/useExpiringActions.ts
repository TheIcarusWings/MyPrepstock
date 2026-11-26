// SPDX-License-Identifier: GPL-3.0-only
// The five row actions of the Expiring list (docs/architecture.md 8.13) with their Undo toast: one
// write through `expiringAction`, a toast whose Undo reverts it, and "Replaced" opening the add flow
// for the same product. Shared by the phone screen and the desktop table (docs/design/desktop-web.md
// §4.3), so both say and undo exactly the same.
import { useIonRouter } from '@ionic/react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Id } from '../../../domain/types';
import { formatNumber } from '../../../i18n/format';
import { addBatchPath } from '../../../routes';
import { useOperations } from '../../hooks/useOperations';
import type { DueEntry } from '../../hooks/useReadiness';
import type { RowAction } from './model';

/** What Undo does for the toast that is up; `null` = a plain notice. */
export type UndoTarget =
  | { kind: 'group'; groupId: Id }
  | { kind: 'snooze'; batchId: Id; previousSnoozedUntil: string | null };

export interface ExpiringToast {
  id: number;
  message: string;
  undo: UndoTarget | null;
}

export function useExpiringActions(onStart?: () => void) {
  const { t } = useTranslation('expiring');
  const router = useIonRouter();
  const ops = useOperations();
  const [toast, setToast] = useState<ExpiringToast | null>(null);
  const toastSeq = useRef(0);
  const busy = useRef(false);
  const start = useRef(onStart);
  start.current = onStart;

  const showToast = useCallback((message: string, undo: UndoTarget | null) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, message, undo });
  }, []);

  const act = useCallback(
    async (entry: DueEntry, action: RowAction) => {
      if (busy.current) return;
      busy.current = true;
      start.current?.();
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

  const undo = useCallback(
    async (target: UndoTarget) => {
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
    },
    [ops, showToast, t],
  );

  return { toast, setToast, act, undo };
}
