// SPDX-License-Identifier: GPL-3.0-only
// A bottom sheet with one choice per row (Country, Language). Built with the kit's sheet look
// (`.sheet`, `.grab`) so it is the same in iOS and Material modes and needs nothing but this file.
// Dialog behaviour: focus moves to the selected option, Tab stays inside, Escape and the dimmed
// background close it, and focus returns to the row that opened it.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckGlyph } from './icons';
import { useBackClose } from '../../hooks/useBackClose';

export interface Choice {
  value: string;
  label: string;
  /** BCP 47 language of the label (language names are written in their own language). */
  lang?: string;
}

export function ChoiceSheet({
  title,
  cancelLabel,
  choices,
  selected,
  footer,
  onChoose,
  onClose,
}: {
  title: string;
  cancelLabel: string;
  choices: readonly Choice[];
  selected: string;
  /** A note under the list (Language: the community review note). */
  footer?: ReactNode;
  onChoose: (value: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  useBackClose(true, onClose);

  useEffect(() => {
    const target = sheet.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    (target ?? sheet.current?.querySelector<HTMLElement>('button'))?.focus();
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const buttons = Array.from(sheet.current?.querySelectorAll<HTMLElement>('button') ?? []);
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="mp-onb-sheetwrap" onKeyDown={onKeyDown}>
      <div className="mp-onb-dim" data-testid="sheet-dim" onClick={onClose} />
      <div
        ref={sheet}
        className="mp-onb-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="mp-onb-grab" aria-hidden="true" />
        <h2 id={titleId} className="mp-onb-sheet__title">
          {title}
        </h2>
        <div className="mp-onb-grp" role="radiogroup" aria-labelledby={titleId}>
          {choices.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={c.value === selected}
              className="mp-onb-row"
              onClick={() => onChoose(c.value)}
            >
              <span className="mp-onb-t" style={{ flex: 1 }} lang={c.lang}>
                {c.label}
              </span>
              {c.value === selected && (
                <span className="mp-onb-check">
                  <CheckGlyph />
                </span>
              )}
            </button>
          ))}
        </div>
        {footer}
        <button type="button" className="mp-onb-btn mp-onb-btn--tonal" onClick={onClose}>
          <span>{cancelLabel}</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
