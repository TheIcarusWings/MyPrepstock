// SPDX-License-Identifier: GPL-3.0-only
// "Add what you bought" (docs/design/shopping-list.md SL 8, artboard 137): the ticked lines in shop
// order with what each will ask. Each opens the usual add flow with the item and the amount filled in;
// saving clears the line. "Scan them instead" scans for any ticked line. A line can be taken off the
// list without adding stock: swipe it left, or its × button (SL 14 rule 10). There is no stored
// queue, so leaving keeps the remaining lines ticked.
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { ShoppingLine } from '../../../domain/shopping';
import { Icon } from '../../components/Icon';
import { UndoToast } from '../../components/UndoToast';
import { useOperations } from '../../hooks/useOperations';
import { getAppMode } from '../../theme/mode';
import { addPathForLine, asksOf, queueLines, queueScanPath } from './queue';
import { useShoppingModel } from './ShoppingScreen';
import './shopping.css';

export interface BoughtScreenProps {
  onNavigate(path: string): void;
  /** The add flow for a line takes this page's place, so leaving it returns to the list. */
  onStart?(path: string): void;
  onBack(): void;
  /** Where toasts go: outside the scrolling content, at the bottom of the page. */
  toastHost?: HTMLElement | null;
}

export function BoughtScreen(props: BoughtScreenProps) {
  const { t } = useTranslation('shopping');
  const { t: tc } = useTranslation('common');
  const ops = useOperations();
  const model = useShoppingModel('');
  const { inventory, all, categories, text } = model;
  const [toast, setToast] = useState<{ id: number; message: string; undo: () => void } | null>(null);
  const md = getAppMode() === 'md';

  if (!inventory || !all || !categories) return <div className="mp-sl" data-testid="bought-loading" />;
  const queue = queueLines(all.lines, categories, text.name);

  const start = async (line: ShoppingLine) => {
    await ops.setShoppingMeta({ queueTotal: queue.length });
    (props.onStart ?? props.onNavigate)(addPathForLine(line));
  };
  const takeOff = async (line: ShoppingLine) => {
    if (line.kind === 'manual' || line.kind === 'product') {
      const row = await ops.removeLine(line.id);
      if (row) setToast({ id: Date.now(), message: t('toast.removed', { name: text.name(line) }), undo: () => void ops.restoreLine(row) });
      return;
    }
    // A worked-out line taken off is "Not this trip" (SL 8).
    await ops.setLeftOut(line.id, true);
    setToast({ id: Date.now(), message: t('toast.leftOut', { name: text.name(line) }), undo: () => void ops.setLeftOut(line.id, false).then(() => ops.setChecked(line.id, true, line.foldedRowIds)) });
  };
  const first = queue[0];

  return (
    <div className={`mp-sl${md ? ' md' : ''}`} data-testid="bought">
      <div className="mp-sl-nav">
        <button type="button" className="mp-sl-nb" onClick={props.onBack} data-testid="bought-back">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
            <path d="m15 6-6 6 6 6" />
          </svg>
          {t('bought.back')}
        </button>
      </div>
      <div className="mp-sl-head">
        <h1 tabIndex={-1}>{t('bought.title')}</h1>
        <p className="mp-num">{queue.length > 0 ? t('bought.lead', { count: queue.length }) : t('bought.none')}</p>
      </div>
      {queue.length > 0 && (
        <>
          <div className="mp-sl-grp" data-testid="bought-queue">
            {queue.map((line) => (
              <QueueRow
                key={line.id}
                line={line}
                name={text.name(line)}
                amount={text.amount(line)}
                asks={t(`bought.${asksOf(line, inventory.products)}`)}
                takeOffLabel={t('bought.takeOff', { name: text.name(line) })}
                onOpen={() => void start(line)}
                onTakeOff={() => void takeOff(line)}
              />
            ))}
          </div>
          <p className="mp-sl-foot">{t('bought.swipe')}</p>
        </>
      )}
      <div className="mp-sl-bar">
        {first && (
          <button type="button" className="mp-sl-btn" onClick={() => void start(first)} data-testid="bought-start">
            {t('bought.startWith', { name: text.name(first) })}
          </button>
        )}
        {first && (
          <button
            type="button"
            className="mp-sl-btn mp-sl-btn--tonal"
            onClick={() => {
              void ops.setShoppingMeta({ queueTotal: queue.length });
              (props.onStart ?? props.onNavigate)(queueScanPath());
            }}
            data-testid="bought-scan"
          >
            <Icon name="scan" size={20} />
            {t('bought.scan')}
          </button>
        )}
        <button type="button" className="mp-sl-btn mp-sl-btn--text" onClick={props.onBack} data-testid="bought-not-now">
          {t('bought.notNow')}
        </button>
      </div>
      {toast &&
        (props.toastHost ? createPortal : (n: ReactNode) => n)(
          <UndoToast
            key={toast.id}
            message={toast.message}
            actionLabel={tc('actions.undo')}
            onAction={toast.undo}
            onDismiss={() => setToast(null)}
          />,
          props.toastHost as HTMLElement,
        )}
    </div>
  );
}

function QueueRow(props: {
  line: ShoppingLine;
  name: string;
  amount: { value: string; unit: string } | null;
  asks: string;
  takeOffLabel: string;
  onOpen(): void;
  onTakeOff(): void;
}) {
  const startX = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const down = (e: PointerEvent) => {
    startX.current = e.clientX;
  };
  const move = (e: PointerEvent) => {
    if (startX.current !== null) setDx(Math.min(0, e.clientX - startX.current));
  };
  const up = () => {
    if (dx < -90) props.onTakeOff();
    startX.current = null;
    setDx(0);
  };
  return (
    <div className="mp-sl-qrow" data-testid={`queue-${props.line.id}`}>
      <button
        type="button"
        className="mp-sl-ln mp-sl-ln--queue"
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => {
          if (dx === 0) props.onOpen();
        }}
      >
        <span className="mp-sl-g">
          <span className="mp-sl-t">{props.name}</span>
          <span className="mp-sl-d">{props.asks}</span>
        </span>
        {props.amount && (
          <span className="mp-sl-qt mp-num">
            <b>{props.amount.value}</b>
            <span>{props.amount.unit}</span>
          </span>
        )}
        <span className="mp-sl-chev" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </span>
      </button>
      <button type="button" className="mp-sl-x" aria-label={props.takeOffLabel} onClick={props.onTakeOff} data-testid={`queue-off-${props.line.id}`}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
