// SPDX-License-Identifier: GPL-3.0-only
// The layout of the web app by viewport (docs/design/desktop-web.md §2). One hook, built on
// `matchMedia` listeners (no resize polling); components read it for structure and CSS for sizing.
//
//   compact   width < 768, or height < 500, or a native build: today's phone layout, untouched
//   medium    768–1023: rail, one centred column, pushed detail pages
//   expanded  1024–1279: rail, master–detail
//   wide      ≥ 1280: sidebar, master–detail
//
// Native Capacitor builds are always `compact` (§10, owner decision 4): the platform check is the
// guarantee, not the width. While the layout is not compact, `<html data-layout="…">` carries it, and
// every desktop rule in the CSS is scoped under that attribute, so a phone never matches one.
import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOptionalServices } from './useServices';

export type Layout = 'compact' | 'medium' | 'expanded' | 'wide';

/** The media queries of the four layouts; the same numbers as ui/theme/layout.css. */
export const LAYOUT_QUERIES = {
  /** Not compact: at least 768 wide and 500 high. */
  desktop: '(min-width: 768px) and (min-height: 500px)',
  /** Master–detail. */
  expanded: '(min-width: 1024px) and (min-height: 500px)',
  wide: '(min-width: 1280px) and (min-height: 500px)',
} as const;

export interface LayoutInput {
  desktop: boolean;
  expanded: boolean;
  wide: boolean;
  /** A native (Capacitor iOS or Android) build. */
  native: boolean;
}

/** The pure rule of §2 and §10. */
export function computeLayout({ desktop, expanded, wide, native }: LayoutInput): Layout {
  if (native || !desktop) return 'compact';
  if (wide) return 'wide';
  if (expanded) return 'expanded';
  return 'medium';
}

/**
 * True on a native build: the platform service is not the web, or Capacitor reports a native
 * platform (`Capacitor.isNativePlatform()`, injected into the WebView before the app loads; read
 * from the global so the PWA bundle carries no bridge code).
 */
export function isNativeBuild(platform: string | undefined, globalObject: object = globalThis): boolean {
  if (platform !== undefined && platform !== 'web') return true;
  const capacitor = (globalObject as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } })
    .Capacitor;
  if (capacitor?.isNativePlatform?.()) return true;
  const name = capacitor?.getPlatform?.();
  return name === 'ios' || name === 'android';
}

/** Master–detail (one page for list and detail): `expanded` and `wide`. */
export function isMasterDetail(layout: Layout): boolean {
  return layout === 'expanded' || layout === 'wide';
}

function query(q: string): MediaQueryList | null {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(q)
      : null;
  } catch {
    return null;
  }
}

/** The current layout from the live media queries; listens until the returned function is called. */
export function watchLayout(native: boolean, onChange: (layout: Layout) => void): () => void {
  if (native) return () => undefined;
  const lists = [LAYOUT_QUERIES.desktop, LAYOUT_QUERIES.expanded, LAYOUT_QUERIES.wide].map(query);
  const emit = () =>
    onChange(
      computeLayout({
        desktop: lists[0]?.matches ?? false,
        expanded: lists[1]?.matches ?? false,
        wide: lists[2]?.matches ?? false,
        native,
      }),
    );
  lists.forEach((l) => l?.addEventListener('change', emit));
  emit();
  return () => lists.forEach((l) => l?.removeEventListener('change', emit));
}

export function readLayout(native: boolean): Layout {
  let current: Layout = 'compact';
  watchLayout(native, (l) => {
    current = l;
  })();
  return current;
}

const LayoutContext = createContext<Layout | null>(null);

function useComputedLayout(): Layout {
  const services = useOptionalServices();
  const native = isNativeBuild(services?.platform.platform);
  const [layout, setLayout] = useState<Layout>(() => readLayout(native));
  useEffect(() => watchLayout(native, setLayout), [native]);
  return layout;
}

/**
 * Provides the layout to the tree and mirrors it on `<html data-layout>` (absent when compact), so
 * desktop CSS can never apply to a phone or a native build.
 */
export function LayoutProvider({ children }: { children: ReactNode }) {
  const layout = useComputedLayout();
  useEffect(() => {
    const root = document.documentElement;
    if (layout === 'compact') delete root.dataset['layout'];
    else root.dataset['layout'] = layout;
    return () => {
      delete root.dataset['layout'];
    };
  }, [layout]);
  const value = useMemo(() => layout, [layout]);
  return createElement(LayoutContext.Provider, { value }, children);
}

/** The layout of §2. Outside a `LayoutProvider` it is computed from the media queries directly. */
export function useLayout(): Layout {
  const provided = useContext(LayoutContext);
  const own = useComputedLayoutWhen(provided === null);
  return provided ?? own;
}

/** The standalone computation, only subscribed when no provider is above. */
function useComputedLayoutWhen(enabled: boolean): Layout {
  const services = useOptionalServices();
  const native = isNativeBuild(services?.platform.platform);
  const [layout, setLayout] = useState<Layout>(() => (enabled ? readLayout(native) : 'compact'));
  useEffect(() => (enabled ? watchLayout(native, setLayout) : undefined), [enabled, native]);
  return layout;
}
