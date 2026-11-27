// SPDX-License-Identifier: GPL-3.0-only
// "Link an item I have" (docs/design/add-essentials.md E 6, artboard 82): a bottom sheet (desktop: a
// centred card) with the products that can count for a checklist line, a radio list and one button,
// "Link {name}". Linking writes `essentialId` and nothing else; the caller shows the Undo toast.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { LinkCandidate, LinkCandidates } from '../../../domain/essentialsPicker';
import type { Category, Location } from '../../../domain/types';
import { formatQuantity } from '../../../i18n/format';
import { useBackClose } from '../../hooks/useBackClose';
import { useLayout } from '../../hooks/useLayout';
import { categoryName, locationName } from '../item/format';
import './essentials.css';

export interface LinkSheetProps {
  label: string;
  candidates: LinkCandidates;
  categories: readonly Category[];
  locations: readonly Location[];
  /** The line's category, named in the first list's label. */
  categoryId: string;
  onLink: (candidate: LinkCandidate) => void;
  onAddNew: () => void;
  onClose: () => void;
}

export function LinkSheet(props: LinkSheetProps) {
  const { t } = useTranslation('essentials');
  const { t: tc } = useTranslation('common');
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  const { inCategory, other } = props.candidates;
  const [showOther, setShowOther] = useState(inCategory.length === 0);
  const [selected, setSelected] = useState<string | null>((inCategory[0] ?? other[0])?.product.id ?? null);
  useBackClose(true, props.onClose);
  const desk = useLayout() !== 'compact';

  useEffect(() => {
    // E 12: the first candidate gets focus; on close, the control that opened the sheet.
    sheet.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const all = [...inCategory, ...other];
  const chosen = all.find((c) => c.product.id === selected) ?? null;
  const category = props.categories.find((c) => c.id === props.categoryId);
  const categoryOf = (id: string) => props.categories.find((c) => c.id === id);
  const where = (c: LinkCandidate) => {
    const loc = props.locations.find((l) => l.id === c.locationId);
    return t('link.item', {
      quantity: formatQuantity(c.quantity, c.product.unit, c.product.unitLabel),
      location: loc ? locationName(loc) : '',
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      props.onClose();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const radios = Array.from(sheet.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []);
      const i = radios.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      const next = radios[(i + (e.key === 'ArrowDown' ? 1 : radios.length - 1)) % radios.length];
      next?.focus();
      next?.click();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = Array.from(sheet.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const radio = (c: LinkCandidate) => (
    <button
      key={c.product.id}
      type="button"
      role="radio"
      aria-checked={selected === c.product.id}
      tabIndex={selected === c.product.id || (selected === null && c === all[0]) ? 0 : -1}
      className={`mp-es-opt${selected === c.product.id ? ' mp-es-opt--on' : ''}`}
      onClick={() => setSelected(c.product.id)}
      data-testid="link-candidate"
    >
      <span className={`mp-es-rd${selected === c.product.id ? ' mp-es-rd--on' : ''}`} aria-hidden="true" />
      <span className="mp-es-g">
        <span className="mp-es-t">{c.product.name}</span>
        <span className="mp-es-d mp-es-num">{where(c)}</span>
      </span>
    </button>
  );

  const groups = new Map<string, LinkCandidate[]>();
  for (const c of other) groups.set(c.product.categoryId, [...(groups.get(c.product.categoryId) ?? []), c]);

  return createPortal(
    <div className={`mp-es-sheetwrap${desk ? ' mp-es-sheetwrap--desk' : ''}`} onKeyDown={onKeyDown}>
      <div className="mp-es-dim" data-testid="link-dim" onClick={props.onClose} />
      <div ref={sheet} className="mp-es-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="link-sheet">
        <div className="mp-es-grab" aria-hidden="true" />
        <h2 id={titleId} className="mp-es-sheet__title">
          {t('link.title', { label: props.label })}
        </h2>
        <p className="mp-es-sheet__sub">{t('link.sub')}</p>
        <div className="mp-es-sheet__scroll">
          {inCategory.length > 0 && (
            <div className="mp-es-opts" role="radiogroup" aria-label={t('link.list.a11y', { category: category ? categoryName(category) : '' })}>
              {inCategory.map(radio)}
            </div>
          )}
          {other.length > 0 && !showOther && (
            <button type="button" className="mp-es-txbtn" onClick={() => setShowOther(true)} data-testid="link-other">
              {t('link.other')}
            </button>
          )}
          {showOther &&
            [...groups.entries()].map(([categoryId, list]) => {
              const cat = categoryOf(categoryId);
              const name = cat ? categoryName(cat) : '';
              return (
                <div key={categoryId} className="mp-es-opts-group">
                  <h3 className="mp-es-opts-title">{name}</h3>
                  <div className="mp-es-opts" role="radiogroup" aria-label={t('link.list.a11y', { category: name })}>
                    {list.map(radio)}
                  </div>
                </div>
              );
            })}
        </div>
        <div className="mp-es-sheet__actions">
          <button
            type="button"
            className="mp-es-btn"
            disabled={chosen === null}
            onClick={() => chosen && props.onLink(chosen)}
            data-testid="link-confirm"
          >
            {chosen ? t('link.confirm', { name: chosen.product.name }) : tc('actions.done')}
          </button>
          <button type="button" className="mp-es-btn mp-es-btn--text" onClick={props.onAddNew} data-testid="link-add-new">
            {t('link.addNew')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
