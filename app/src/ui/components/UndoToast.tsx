// SPDX-License-Identifier: GPL-3.0-only
// UndoToast: the toast of the kit (`.toast`) on iOS and the snackbar on Material (docs/architecture.md
// 4.8, 11.3, 16.4 E6). It lives for `duration` (6 s) and is gone; the Undo button runs `onAction`.
// The countdown pauses while the pointer is over the toast or focus is inside it, and resumes with
// the time that was left, so nobody loses the Undo while reaching for it (WCAG 2.2.1).
// Render it inside an IonPage, after the IonContent: it is positioned at the bottom of the page,
// which is just above the tab bar. Give it a new `key` for each message so the timer starts over.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLayout } from '../hooks/useLayout';
import { getAppMode } from '../theme/mode';
import './UndoToast.css';

export const UNDO_TOAST_MS = 6000;

/**
 * Desktop web layout (docs/design/desktop-web.md §4.6 rule 5): one toast on screen at a time, in one
 * host (`#mp-toast-host`, rendered by the desktop chrome outside the pages). Pages and panes stay
 * mounted side by side there, so a newer toast dismisses the one before it (its action stays done;
 * only its Undo goes), and no page-transition copy of a page can carry a second toast. The phone
 * shows one page at a time and keeps the toast inside its page, unchanged.
 */
export const TOAST_HOST_ID = 'mp-toast-host';

const hostListeners = new Set<() => void>();
/** The desktop chrome tells toasts when its host element appears or goes. */
export function toastHostChanged(): void {
  hostListeners.forEach((l) => l());
}
function subscribeHost(listener: () => void): () => void {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}
const getHost = () => (typeof document === 'undefined' ? null : document.getElementById(TOAST_HOST_ID));
const shown = new Set<{ dismiss: () => void }>();

/** Registers a desktop toast and dismisses every earlier one. Exported for tests. */
export function claimToastSlot(entry: { dismiss: () => void }): () => void {
  for (const other of [...shown]) {
    shown.delete(other);
    other.dismiss();
  }
  shown.add(entry);
  return () => {
    shown.delete(entry);
  };
}

export interface UndoToastProps {
  message: string;
  /** Label of the action button ("Undo"); omit for a plain notice. */
  actionLabel?: string;
  onAction?: () => void;
  /** Called when the time is up. The parent removes the toast. */
  onDismiss: () => void;
  duration?: number;
  /** The iOS tick says "done"; a notice of something that did not work goes without it. */
  tick?: boolean;
}

export function UndoToast({
  message,
  actionLabel,
  onAction,
  onDismiss,
  duration = UNDO_TOAST_MS,
  tick = true,
}: UndoToastProps) {
  const mode = getAppMode();
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  // Time left, when the countdown started, and why it is held (pointer over, focus inside).
  const left = useRef(duration);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const holds = useRef({ hover: false, focus: false });

  const run = useCallback(() => {
    if (timer.current !== undefined || holds.current.hover || holds.current.focus) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => dismiss.current(), left.current);
  }, []);
  const hold = useCallback(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    left.current = Math.max(0, left.current - (Date.now() - startedAt.current));
  }, []);
  const setHold = (kind: 'hover' | 'focus', on: boolean) => {
    holds.current[kind] = on;
    if (on) hold();
    else run();
  };

  useEffect(() => {
    left.current = duration;
    run();
    return () => {
      if (timer.current !== undefined) clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [duration, run]);

  const single = useLayout() !== 'compact';
  useEffect(() => (single ? claimToastSlot({ dismiss: () => dismiss.current() }) : undefined), [single]);
  const host = useSyncExternalStore(subscribeHost, getHost, () => null);

  const toast = (
    <div className={`mp-toast-host mp-toast-host--${mode}`}>
      <div
        className={`mp-toast mp-toast--${mode}`}
        role="status"
        aria-live="polite"
        data-testid="undo-toast"
        onPointerEnter={() => setHold('hover', true)}
        onPointerLeave={() => setHold('hover', false)}
        onFocus={() => setHold('focus', true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHold('focus', false);
        }}
      >
        {mode === 'ios' && tick && (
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
  return single && host ? createPortal(toast, host) : toast;
}
