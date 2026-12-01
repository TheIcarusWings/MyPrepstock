// SPDX-License-Identifier: GPL-3.0-only
// The sheet the essentials screens open (the line's "more" menu, "Link an item I have"): a bottom
// sheet on the phone, a centred card on the desktop layout. A modal dialog: focus starts on its first
// control (or the one marked `data-autofocus`), Tab stays inside, Escape, the backdrop and Android
// back close it, and focus returns to the control that opened it.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '../../hooks/useBackClose';
import { useLayout } from '../../hooks/useLayout';
import './essentials.css';

export function Sheet({
  title,
  testId,
  onClose,
  children,
}: {
  title: string;
  testId: string;
  onClose(): void;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  const desk = useLayout() !== 'compact';

  useEffect(() => {
    const back = document.activeElement;
    box.current?.querySelector<HTMLElement>('[data-autofocus], button')?.focus();
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab') {
      const all = [
        ...(box.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]):not([tabindex="-1"])',
        ) ?? []),
      ];
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (edge && document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
      }
    }
  };

  return createPortal(
    <div className={`mp-es-wrap${desk ? ' mp-es-wrap--desk' : ''}`} onKeyDown={onKeyDown}>
      <div className="mp-es-dim" onClick={onClose} />
      <div
        ref={box}
        className="mp-es-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        data-testid={testId}
      >
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
