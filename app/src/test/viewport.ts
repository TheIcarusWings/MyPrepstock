// SPDX-License-Identifier: GPL-3.0-only
// A viewport for tests of the desktop web layout: `window.matchMedia` answering min/max width and
// height queries, with live change events when the viewport is resized.
import { vi } from 'vitest';

/** A matchMedia that answers width/height queries for a viewport, with live change events. */
export function mockViewport(width: number, height: number) {
  const lists: { query: string; list: MediaQueryList; listeners: Set<() => void> }[] = [];
  const size = { width, height };
  const evaluate = (query: string) => {
    const parts = [...query.matchAll(/\((min|max)-(width|height):\s*(\d+)px\)/g)];
    // Anything else (colour scheme, reduced motion) does not match.
    return (
      parts.length > 0 &&
      parts.every(([, minmax, dim, px]) => {
        const value = size[dim as 'width' | 'height'];
        return minmax === 'min' ? value >= Number(px) : value <= Number(px);
      })
    );
  };
  const original = window.matchMedia;
  window.matchMedia = vi.fn((query: string) => {
    const listeners = new Set<() => void>();
    const list = {
      get matches() {
        return evaluate(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
    lists.push({ query, list, listeners });
    return list;
  });
  return {
    resize(w: number, h: number) {
      size.width = w;
      size.height = h;
      lists.forEach((l) => l.listeners.forEach((cb) => cb()));
    },
    restore() {
      window.matchMedia = original;
    },
  };
}

