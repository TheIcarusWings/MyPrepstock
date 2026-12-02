// SPDX-License-Identifier: GPL-3.0-only
// The press-and-hold menu of a row (docs/architecture.md 8.13): the same actions as the swipe, as a
// sheet. It is also the way to the actions for anyone who cannot swipe (screen readers, keyboard:
// the context-menu key opens it). Escape, the backdrop and Cancel close it.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../components/Icon';
import { ExpIcon, type ExpIconName } from './icons';
import type { RowAction } from './model';
import { useBackClose } from '../../hooks/useBackClose';

export interface RowActions {
  /** Self-filled water: "Replaced" reads Refilled and Donate is hidden. */
  selfFilled: boolean;
}

/** The actions of a row, in menu order. */
export function actionsFor({ selfFilled }: RowActions): RowAction[] {
  return selfFilled ? ['used', 'refilled', 'snooze'] : ['used', 'replaced', 'donate', 'snooze'];
}

export const ACTION_ICON: Record<RowAction, ExpIconName> = {
  used: 'check',
  replaced: 'replace',
  refilled: 'replace',
  donate: 'donate',
  snooze: 'snooze',
};

export function ActionMenu({
  name,
  selfFilled,
  onAct,
  onClose,
  addToList,
}: {
  name: string;
  selfFilled: boolean;
  onAct: (action: RowAction) => void;
  onClose: () => void;
  /** docs/design/shopping-list.md SL 4 entry 2: "Add to shopping list" for a row not on it. */
  addToList?: { label: string; sub: string; run: () => void } | null;
}) {
  const { t } = useTranslation('expiring');
  const first = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(true, onClose);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="mp-exp-scrim" data-testid="expiring-menu-scrim" onClick={onClose}>
      <div
        className="mp-exp-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t('actions.menu', { name })}
        data-testid="expiring-menu"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="mp-exp-sheet-title">{name}</p>
        <div className="mp-exp-sheet-list">
          {addToList && (
            <button type="button" className="mp-exp-opt mp-exp-opt--two" data-testid="menu-add-to-list" onClick={addToList.run}>
              <Icon name="cart" size={20} />
              <span className="mp-exp-opt-g">
                <span>{addToList.label}</span>
                <span className="mp-exp-opt-sub">{addToList.sub}</span>
              </span>
            </button>
          )}
          {actionsFor({ selfFilled }).map((action, i) => (
            <button
              key={action}
              ref={i === 0 ? first : undefined}
              type="button"
              className="mp-exp-opt"
              data-testid={`menu-${action}`}
              onClick={() => onAct(action)}
            >
              <ExpIcon name={ACTION_ICON[action]} size={20} />
              <span>{t(`actions.${action}`)}</span>
            </button>
          ))}
        </div>
        <button type="button" className="mp-exp-cancel" data-testid="menu-cancel" onClick={onClose}>
          {t('actions.cancel')}
        </button>
      </div>
    </div>
  );
}
