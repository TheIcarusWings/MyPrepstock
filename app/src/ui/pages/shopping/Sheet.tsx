// SPDX-License-Identifier: GPL-3.0-only
// The shopping list's sheets (docs/design/shopping-list.md SL 14 rule 5): a bottom sheet on the phone,
// a centred card on the desktop layout. A modal dialog with a labelled title: focus starts on the
// control marked `data-autofocus` (else the first one), Tab stays inside, Escape, the backdrop and
// Android back close it, and focus returns to the control that opened it.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '../../hooks/useBackClose';
import { useLayout } from '../../hooks/useLayout';
import { getAppMode } from '../../theme/mode';
import './shopping.css';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex="0"]';

export function Sheet({
  title,
  testId,
  onClose,
  children,
  wide,
}: {
  title: string;
  testId: string;
  onClose(): void;
  children: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  const desk = useLayout() !== 'compact';

  useEffect(() => {
    const back = document.activeElement;
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab') {
      const all = [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (edge && document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
      }
    }
  };

  return createPortal(
    <div
      className={`mp-sl-wrap${desk ? ' mp-sl-wrap--desk' : ''}${getAppMode() === 'md' ? ' md' : ''}`}
      onKeyDown={onKeyDown}
    >
      <div className="mp-sl-dim" onClick={onClose} />
      <div
        ref={box}
        className={`mp-sl-sheet${wide ? ' mp-sl-sheet--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        data-testid={testId}
      >
        {!desk && <div className="mp-sl-grab" aria-hidden="true" />}
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
