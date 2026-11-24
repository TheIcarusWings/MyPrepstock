// SPDX-License-Identifier: GPL-3.0-only
// The grouped list, windowed above VIRTUALISE_ABOVE rows (docs/architecture.md 19 T9). Every item
// has a fixed height, so the visible slice comes from prefix sums and a binary search; the list
// listens to the page's scroll element and renders only the rows in view plus an overscan. Below
// the threshold the same code renders everything.
import type { ReactNode } from 'react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HEADER_HEIGHT, VIRTUALISE_ABOVE, type ListItem } from './model';

const OVERSCAN_PX = 480;

interface Slice {
  start: number;
  end: number;
}

/** First index whose bottom edge is below `y`. */
function firstBelow(tops: readonly number[], y: number): number {
  let lo = 0;
  let hi = tops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((tops[mid + 1] as number) > y) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export interface InventoryListProps {
  items: readonly ListItem[];
  rowHeight: number;
  /** The page's scrolling element; `null` before it is known (the first frame, tests). */
  scrollEl: HTMLElement | null;
  renderItem: (item: ListItem) => ReactNode;
}

function InventoryListImpl({ items, rowHeight, scrollEl, renderItem }: InventoryListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const rowCount = useMemo(() => items.filter((i) => i.kind === 'row').length, [items]);
  const virtual = rowCount > VIRTUALISE_ABOVE;

  // tops[i] is the offset of item i; tops[n] the total height.
  const tops = useMemo(() => {
    const out = new Array<number>(items.length + 1);
    let y = 0;
    items.forEach((item, i) => {
      out[i] = y;
      y += item.kind === 'header' ? HEADER_HEIGHT : rowHeight;
    });
    out[items.length] = y;
    return out;
  }, [items, rowHeight]);

  const compute = useCallback((): Slice => {
    const list = listRef.current;
    const viewport = scrollEl?.clientHeight || window.innerHeight;
    let from = 0;
    if (list && scrollEl) {
      const listTop =
        list.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop;
      from = scrollEl.scrollTop - listTop;
    }
    const start = firstBelow(tops, from - OVERSCAN_PX);
    const end = Math.min(items.length, firstBelow(tops, from + viewport + OVERSCAN_PX) + 1);
    return { start, end };
  }, [scrollEl, tops, items.length]);

  const [slice, setSlice] = useState<Slice>(() => compute());

  const update = useCallback(() => {
    const next = compute();
    setSlice((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, [compute]);

  useLayoutEffect(() => {
    if (virtual) update();
  }, [virtual, update]);

  useEffect(() => {
    if (!virtual) return undefined;
    const target: HTMLElement | Window = scrollEl ?? window;
    target.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      target.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [virtual, scrollEl, update]);

  const start = virtual ? Math.min(slice.start, items.length) : 0;
  const end = virtual ? Math.min(slice.end, items.length) : items.length;
  const visible = items.slice(start, end);

  return (
    <div
      ref={listRef}
      className="mp-inv-list"
      style={{ height: tops[items.length] }}
      data-virtual={virtual ? 'true' : 'false'}
      data-testid="inventory-list"
    >
      {visible.map((item, i) => (
        <div
          key={item.key}
          className="mp-inv-slot"
          style={{
            top: tops[start + i],
            height: item.kind === 'header' ? HEADER_HEIGHT : rowHeight,
          }}
        >
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}

export const InventoryList = memo(InventoryListImpl);
