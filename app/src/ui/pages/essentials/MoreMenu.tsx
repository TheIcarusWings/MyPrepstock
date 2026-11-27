// SPDX-License-Identifier: GPL-3.0-only
// The "more" menu of a checklist line (docs/design/add-essentials.md E 5.4): Add a new one, Scan its
// barcode, Link an item I have, Show what counts. A bottom sheet on the phone, a small centred card on
// the desktop layout. Escape, the backdrop, Android back and Cancel close it; focus starts on the
// first action and returns to the "more" button.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBackClose } from '../../hooks/useBackClose';
import { useLayout } from '../../hooks/useLayout';
import './essentials.css';

export interface MoreAction {
  id: string;
  label: string;
  run: () => void;
}

export function MoreMenu({
  title,
  actions,
  cancelLabel,
  onClose,
}: {
  title: string;
  actions: readonly MoreAction[];
  cancelLabel: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const first = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(true, onClose);
  const desk = useLayout() !== 'compact';

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return createPortal(
    <div className={`mp-es-sheetwrap${desk ? ' mp-es-sheetwrap--desk' : ''}`}>
      <div className="mp-es-dim" data-testid="es-menu-dim" onClick={onClose} />
      <div className="mp-es-sheet mp-es-menu" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="es-menu">
        <div className="mp-es-grab" aria-hidden="true" />
        <h2 id={titleId} className="mp-es-menu__title">
          {title}
        </h2>
        <div className="mp-es-menu__list" role="menu" aria-labelledby={titleId}>
          {actions.map((a, i) => (
            <button
              key={a.id}
              ref={i === 0 ? first : undefined}
              type="button"
              role="menuitem"
              className="mp-es-menu__item"
              data-testid={`es-menu-${a.id}`}
              onClick={() => {
                onClose();
                a.run();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button type="button" className="mp-es-btn mp-es-btn--text" data-testid="es-menu-cancel" onClick={onClose}>
          {cancelLabel}
        </button>
      </div>
    </div>,
    document.body,
  );
}
