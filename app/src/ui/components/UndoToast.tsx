// SPDX-License-Identifier: GPL-3.0-only
// UndoToast: the toast of the kit (`.toast`) on iOS and the snackbar on Material (docs/architecture.md
// 4.8, 11.3, 16.4 E6). It lives for `duration` (6 s) and is gone; the Undo button runs `onAction`.
// Render it inside an IonPage, after the IonContent: it is positioned at the bottom of the page,
// which is just above the tab bar. Give it a new `key` for each message so the timer starts over.
import { useEffect, useRef } from 'react';
import { getAppMode } from '../theme/mode';
import './UndoToast.css';

export const UNDO_TOAST_MS = 6000;

export interface UndoToastProps {
  message: string;
  /** Label of the action button ("Undo"); omit for a plain notice. */
  actionLabel?: string;
  onAction?: () => void;
  /** Called when the time is up. The parent removes the toast. */
  onDismiss: () => void;
  duration?: number;
}

export function UndoToast({
  message,
  actionLabel,
  onAction,
  onDismiss,
  duration = UNDO_TOAST_MS,
}: UndoToastProps) {
  const mode = getAppMode();
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    const timer = setTimeout(() => dismiss.current(), duration);
    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <div className={`mp-toast-host mp-toast-host--${mode}`}>
      <div className={`mp-toast mp-toast--${mode}`} role="status" data-testid="undo-toast">
        {mode === 'ios' && (
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" className="mp-toast__tick">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
        <span className="mp-toast__text">{message}</span>
        {actionLabel && onAction && (
          <button type="button" className="mp-toast__action" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
