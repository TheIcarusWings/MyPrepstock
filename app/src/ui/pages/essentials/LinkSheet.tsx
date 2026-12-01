// SPDX-License-Identifier: GPL-3.0-only
// "Link an item I have" (docs/design/add-essentials.md E 6, artboard 82): the products that can count
// for a checklist line as radio lists (the line's category first, the others on request) and one
// button, "Link {name}". Linking writes `essentialId` and nothing else; the caller shows the Undo toast.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { LinkCandidate, LinkCandidates } from '../../../domain/essentialsPicker';
import type { Category, Location } from '../../../domain/types';
import { formatQuantity } from '../../../i18n/format';
import { categoryName, locationName } from '../item/format';
import { Sheet } from './Sheet';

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
  const { inCategory, other } = props.candidates;
  const [showOther, setShowOther] = useState(inCategory.length === 0);
  const [selected, setSelected] = useState((inCategory[0] ?? other[0])?.product.id);
  const chosen = [...inCategory, ...other].find((c) => c.product.id === selected);
  const catName = (id: string) => {
    const c = props.categories.find((x) => x.id === id);
    return c ? categoryName(c) : '';
  };
  const groups = [...new Set(other.map((c) => c.product.categoryId))].map(
    (id) => [id, other.filter((c) => c.product.categoryId === id)] as const,
  );

  // A radio group: the arrow keys move and select.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
    const i = radios.indexOf(document.activeElement as HTMLElement);
    const next = radios[(i + (e.key === 'ArrowDown' ? 1 : radios.length - 1)) % radios.length];
    e.preventDefault();
    next?.focus();
    next?.click();
  };

  const list = (items: readonly LinkCandidate[], name: string) => (
    <div
      className="mp-es-opts"
      role="radiogroup"
      aria-label={t('link.list.a11y', { category: name })}
      onKeyDown={onKeyDown}
    >
      {items.map((c) => {
        const on = c.product.id === selected;
        const loc = props.locations.find((l) => l.id === c.locationId);
        return (
          <button
            key={c.product.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            {...(on ? { 'data-autofocus': '' } : {})}
            onClick={() => setSelected(c.product.id)}
            data-testid="link-candidate"
          >
            <span className="mp-es-g">
              <span className="mp-es-t">{c.product.name}</span>
              <span className="mp-es-d">
                {t('link.item', {
                  quantity: formatQuantity(c.quantity, c.product.unit, c.product.unitLabel),
                  location: loc ? locationName(loc) : '',
                })}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <Sheet
      title={t('link.title', { label: props.label })}
      testId="link-sheet"
      onClose={props.onClose}
    >
      <p>{t('link.sub')}</p>
      <div className="mp-es-scroll">
        {inCategory.length > 0 && list(inCategory, catName(props.categoryId))}
        {showOther
          ? groups.map(([id, items]) => (
              <div key={id}>
                <h3>{catName(id)}</h3>
                {list(items, catName(id))}
              </div>
            ))
          : other.length > 0 && (
              <button
                type="button"
                className="mp-es-btn mp-es-btn--text"
                onClick={() => setShowOther(true)}
              >
                {t('link.other')}
              </button>
            )}
      </div>
      <button
        type="button"
        className="mp-es-btn"
        disabled={!chosen}
        onClick={() => chosen && props.onLink(chosen)}
        data-testid="link-confirm"
      >
        {t('link.confirm', { name: chosen?.product.name ?? '' })}
      </button>
      <button type="button" className="mp-es-btn mp-es-btn--text" onClick={props.onAddNew}>
        {t('link.addNew')}
      </button>
    </Sheet>
  );
}
