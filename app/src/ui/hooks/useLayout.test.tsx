// SPDX-License-Identifier: GPL-3.0-only
// The breakpoint hook of the desktop web layout (docs/design/desktop-web.md §2, §10): each boundary,
// the height rule, the native rule, live changes and the `<html data-layout>` mirror.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFakePlatform } from '../../services/platform/platform.fake';
import { createFakeScanner } from '../../services/scanner/scanner.fake';
import type { Platform } from '../../services/platform/types';
import { mockViewport } from '../../test/viewport';
import { ServicesProvider } from './useServices';
import {
  computeLayout,
  isMasterDetail,
  isNativeBuild,
  LayoutProvider,
  useLayout,
  type Layout,
} from './useLayout';

function Probe() {
  return <span data-testid="layout">{useLayout()}</span>;
}

function renderAt(platform: Platform = 'web') {
  const services = { platform: createFakePlatform({ platform }), scanner: createFakeScanner() };
  return render(
    <ServicesProvider services={services as never}>
      <LayoutProvider>
        <Probe />
      </LayoutProvider>
    </ServicesProvider>,
  );
}

describe('computeLayout (§2)', () => {
  const at = (width: number, height: number, native = false): Layout =>
    computeLayout({
      desktop: width >= 768 && height >= 500,
      expanded: width >= 1024 && height >= 500,
      wide: width >= 1280 && height >= 500,
      native,
    });

  it.each([
    [360, 800, 'compact'],
    [767, 900, 'compact'],
    [768, 900, 'medium'],
    [1023, 900, 'medium'],
    [1024, 768, 'expanded'],
    [1279, 800, 'expanded'],
    [1280, 800, 'wide'],
    [1440, 900, 'wide'],
    [2560, 1440, 'wide'],
  ] as const)('%i × %i is %s', (w, h, layout) => {
    expect(at(w, h)).toBe(layout);
  });

  it('keeps a phone in landscape (932 × 430) on the phone layout: height under 500', () => {
    expect(at(932, 430)).toBe('compact');
    expect(at(1440, 499)).toBe('compact');
  });

  it('is always compact on a native build, at any size', () => {
    expect(at(1440, 900, true)).toBe('compact');
    expect(at(2560, 1440, true)).toBe('compact');
  });

  it('turns master–detail on from 1024 only', () => {
    expect(isMasterDetail('compact')).toBe(false);
    expect(isMasterDetail('medium')).toBe(false);
    expect(isMasterDetail('expanded')).toBe(true);
    expect(isMasterDetail('wide')).toBe(true);
  });
});

describe('isNativeBuild (§10, owner decision 4)', () => {
  it('is false for the web platform with no Capacitor bridge', () => {
    expect(isNativeBuild('web', {})).toBe(false);
  });

  it('is true for an iOS or Android platform service', () => {
    expect(isNativeBuild('ios', {})).toBe(true);
    expect(isNativeBuild('android', {})).toBe(true);
  });

  it('is true when Capacitor reports a native platform, whatever the service says', () => {
    expect(isNativeBuild('web', { Capacitor: { isNativePlatform: () => true } })).toBe(true);
    expect(isNativeBuild(undefined, { Capacitor: { getPlatform: () => 'android' } })).toBe(true);
    expect(isNativeBuild(undefined, { Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } })).toBe(
      false,
    );
  });
});

describe('useLayout and LayoutProvider', () => {
  let viewport: ReturnType<typeof mockViewport>;
  beforeEach(() => {
    viewport = mockViewport(1440, 900);
  });
  afterEach(() => {
    viewport.restore();
    delete document.documentElement.dataset['layout'];
  });

  it('reads the viewport and mirrors it on <html data-layout>', () => {
    renderAt();
    expect(screen.getByTestId('layout').textContent).toBe('wide');
    expect(document.documentElement.dataset['layout']).toBe('wide');
  });

  it('follows matchMedia changes across every boundary, without polling', () => {
    renderAt();
    const seen: string[] = [];
    for (const [w, h] of [
      [1279, 900],
      [1023, 900],
      [767, 900],
      [1440, 450],
      [1440, 900],
    ] as const) {
      act(() => viewport.resize(w, h));
      seen.push(screen.getByTestId('layout').textContent ?? '');
    }
    expect(seen).toEqual(['expanded', 'medium', 'compact', 'compact', 'wide']);
  });

  it('removes the attribute while compact, so no desktop rule can match a phone', () => {
    renderAt();
    act(() => viewport.resize(390, 844));
    expect(screen.getByTestId('layout').textContent).toBe('compact');
    expect(document.documentElement.hasAttribute('data-layout')).toBe(false);
  });

  it('gives a native build the phone layout at 1440 × 900', () => {
    renderAt('android');
    expect(screen.getByTestId('layout').textContent).toBe('compact');
    expect(document.documentElement.hasAttribute('data-layout')).toBe(false);
  });

  it('works without a provider (computes from the media queries)', () => {
    const services = { platform: createFakePlatform(), scanner: createFakeScanner() };
    render(
      <ServicesProvider services={services as never}>
        <Probe />
      </ServicesProvider>,
    );
    expect(screen.getByTestId('layout').textContent).toBe('wide');
  });
});
