// SPDX-License-Identifier: GPL-3.0-only
// One batch row of the Expiring list: name, quantity line, due badge and date, with the swipe
// actions of docs/architecture.md 8.13 (Used, Replaced or Refilled, More) and a press-and-hold that
// opens the same actions as a menu. A tap opens the item.
import { memo, useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../components/Icon';
import { formatDate } from '../../../i18n/format';
import { ExpiryBadge } from '../../components/ExpiryBadge';
import { ExpIcon } from './icons';
import { badgeText, type RowAction } from './model';
import type { DueEntry } from '../../hooks/useReadiness';

const ACTION_WIDTH = 72;
const LONG_PRESS_MS = 500;
/** Movement (px) below which a press is still a press. */
const SLOP = 8;

interface Gesture {
  pointerId: number;
  x: number;
  y: number;
  base: number;
  /** The live drag offset; state may lag behind quick pointer events. */
  offset: number;
  mode: 'pending' | 'swipe' | 'ignore';
  timer: number | undefined;
  /** A swipe or a long press happened: the click that follows must not open the item. */
  swallow: boolean;
}

export interface ExpiringRowProps {
  entry: DueEntry;
  name: string;
  /** Quantity line ("2 of 5 packs · Pantry"), and the fill line of self-filled water. */
  detail: string;
  fillLine: string | null;
  /** Go-bag G 8.4 rule 3: under All, a batch in a bag carries a tag (bag icon and its name). */
  bagTag?: { name: string; label: string } | null;
  /** docs/design/shopping-list.md SL 4 entry 2: "On your list" when the product is on the shopping list. */
  onList?: string | null;
  selfFilled: boolean;
  /** This row is swiped open. */
  revealed: boolean;
  onReveal: (open: boolean) => void;
  onAct: (action: RowAction) => void;
  onMenu: () => void;
  onOpen: (path: string) => void;
  path: string;
}

export const ExpiringRow = memo(function ExpiringRow({
  entry,
  name,
  detail,
  fillLine,
  bagTag = null,
  onList = null,
  selfFilled,
  revealed,
  onReveal,
  onAct,
  onMenu,
  onOpen,
  path,
}: ExpiringRowProps) {
  const { t } = useTranslation('expiring');
  const width = ACTION_WIDTH * 3;
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const offset = drag ?? (revealed ? -width : 0);

  useEffect(() => () => window.clearTimeout(gesture.current?.timer), []);

  const clearTimer = () => {
    const g = gesture.current;
    if (g) {
      window.clearTimeout(g.timer);
      g.timer = undefined;
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const g: Gesture = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      base: revealed ? -width : 0,
      offset: revealed ? -width : 0,
      mode: 'pending',
      timer: undefined,
      swallow: false,
    };
    g.timer = window.setTimeout(() => {
      if (g.mode !== 'pending') return;
      g.mode = 'ignore';
      g.swallow = true;
      onMenu();
    }, LONG_PRESS_MS);
    gesture.current = g;
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId || g.mode === 'ignore') return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (g.mode === 'pending') {
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) {
        g.mode = 'ignore';
        clearTimer();
        return;
      }
      if (Math.abs(dx) <= SLOP) return;
      g.mode = 'swipe';
      g.swallow = true;
      clearTimer();
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        /* the pointer is already gone */
      }
    }
    g.offset = Math.min(0, Math.max(-width, g.base + dx));
    setDrag(g.offset);
  };

  const finish = (commit: boolean) => {
    const g = gesture.current;
    clearTimer();
    if (g?.mode === 'swipe') {
      if (commit) onReveal(g.offset < -width / 2);
      setDrag(null);
    }
  };

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const g = gesture.current;
    if (g?.swallow) {
      g.swallow = false;
      return;
    }
    if (revealed) {
      onReveal(false);
      return;
    }
    onOpen(path);
  };

  const { info } = entry;
  const text = badgeText(entry);
  const label =
    text.kind === 'daysAgo'
      ? t('badge.daysAgo', { count: text.count })
      : text.kind === 'days'
        ? t('badge.days', { count: text.count })
        : text.kind === 'refill'
          ? t('badge.refill', { count: text.count })
          : undefined;
  const shown = revealed || drag !== null;
  const secondLabel = selfFilled ? t('actions.refilled') : t('actions.replaced');
  const secondAction: RowAction = selfFilled ? 'refilled' : 'replaced';

  return (
    <li className="mp-exp-item" data-testid="expiring-row" data-batch-id={entry.batch.id}>
      <div
        className={`mp-exp-actions${shown ? ' mp-exp-actions--shown' : ''}`}
        role="group"
        aria-label={t('actions.group', { name })}
        style={{ width }}
      >
        <button
          type="button"
          className="mp-exp-act mp-exp-act--used"
          tabIndex={shown ? 0 : -1}
          data-testid="swipe-used"
          onClick={() => onAct('used')}
        >
          <ExpIcon name="check" />
          {t('actions.used')}
        </button>
        <button
          type="button"
          className="mp-exp-act mp-exp-act--replaced"
          tabIndex={shown ? 0 : -1}
          data-testid={`swipe-${secondAction}`}
          onClick={() => onAct(secondAction)}
        >
          <ExpIcon name="replace" />
          {secondLabel}
        </button>
        <button
          type="button"
          className="mp-exp-act mp-exp-act--more"
          tabIndex={shown ? 0 : -1}
          aria-label={selfFilled ? t('actions.moreA11ySnooze') : t('actions.moreA11y')}
          data-testid="swipe-more"
          onClick={onMenu}
        >
          <ExpIcon name="more" />
          {t('actions.more')}
        </button>
      </div>
      <div
        className={`mp-exp-fg${drag !== null ? ' mp-exp-fg--drag' : ''}`}
        style={{ transform: offset === 0 ? undefined : `translateX(${offset}px)` }}
        data-testid="expiring-row-fg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
        onClick={(event) => {
          // The click that ends a swipe or a long press lands on this wrapper (pointer capture): it
          // must neither open the item nor reach the page, which closes a swiped-open row.
          const g = gesture.current;
          if (g?.swallow) {
            g.swallow = false;
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          clearTimer();
          if (gesture.current) gesture.current.swallow = true;
          onMenu();
        }}
      >
        <a className="mp-exp-row" href={path} draggable={false} onClick={onClick}>
          {selfFilled && (
            <span className="mp-exp-ic">
              <ExpIcon name="drop" size={18} />
            </span>
          )}
          <span className="mp-exp-g">
            <span className="mp-exp-t">{name}</span>
            <span className="mp-exp-d mp-num">
              {detail}
              {bagTag && (
                <span className="mp-exp-bagtag" aria-label={bagTag.label} data-testid="expiring-bag-tag">
                  <Icon name="bag" size={13} />
                  <span aria-hidden="true">{bagTag.name}</span>
                </span>
              )}
              {onList && (
                <span className="mp-exp-bagtag" data-testid="expiring-on-list">
                  <Icon name="cart" size={13} />
                  <span>{onList}</span>
                </span>
              )}
            </span>
            {fillLine !== null && <span className="mp-exp-d mp-num">{fillLine}</span>}
          </span>
          <span className="mp-exp-x">
            <ExpiryBadge info={info} label={label} />
            {info.dueDate !== null && (
              <span className="mp-exp-d mp-num">{formatDate(info.dueDate)}</span>
            )}
          </span>
        </a>
      </div>
    </li>
  );
});
