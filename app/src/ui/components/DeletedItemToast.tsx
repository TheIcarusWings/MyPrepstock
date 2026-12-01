// SPDX-License-Identifier: GPL-3.0-only
// The toast after "Delete item": "Deleted <name>" with Undo. The item page is gone by the time it
// shows (phone: back on Inventory; desktop: the pane is closed), so the notice lives in a small
// store and the Inventory screens render it (`<DeletedItemToast />`). Undo runs `operations/undo`
// on the group `deleteProduct` returned; a refused Undo says so in the same toast.
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Id } from '../../domain/types';
import { useOperations } from '../hooks/useOperations';
import { UndoToast } from './UndoToast';

export interface DeletedItemNotice {
  /** Bumped per notice, so each toast gets its own timer. */
  id: number;
  message: string;
  /** The Undo group of `deleteProduct`; `null` once Undo was tried (a plain notice). */
  groupId: Id | null;
  /** Shown instead when Undo is refused (the item changed meanwhile). */
  undoFailedMessage: string;
}

let current: DeletedItemNotice | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const snapshot = () => current;

/** Called by the item screen right after `deleteProduct`, before it leaves. */
export function announceDeletedItem(notice: Omit<DeletedItemNotice, 'id'>): void {
  seq += 1;
  current = { id: seq, ...notice };
  emit();
}

export function clearDeletedItemNotice(): void {
  if (current === null) return;
  current = null;
  emit();
}

export function DeletedItemToast() {
  const { t: tc } = useTranslation();
  const ops = useOperations();
  const notice = useSyncExternalStore(subscribe, snapshot, () => null);
  // Leaving the screen ends the notice: it must not come back when the screen is opened again.
  useEffect(() => clearDeletedItemNotice, []);

  const undo = useCallback(
    async (n: DeletedItemNotice) => {
      let ok = false;
      try {
        ok = n.groupId !== null && (await ops.undo(n.groupId)).ok;
      } catch {
        ok = false;
      }
      if (ok) clearDeletedItemNotice();
      else announceDeletedItem({ message: n.undoFailedMessage, groupId: null, undoFailedMessage: n.undoFailedMessage });
    },
    [ops],
  );

  if (!notice) return null;
  return (
    <UndoToast
      key={notice.id}
      message={notice.message}
      actionLabel={notice.groupId !== null ? tc('actions.undo') : undefined}
      onAction={notice.groupId !== null ? () => void undo(notice) : undefined}
      onDismiss={clearDeletedItemNotice}
    />
  );
}
