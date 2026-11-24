// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// Token values must equal the design kit (docs/architecture.md 12.1): this test parses
// docs/design/canvas/kit.css and android.css and compares them with tokens.css / material.css.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { customProps, findBlock, parseBlocks } from '../../../scripts/css-vars.mjs';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf-8');

const kit = parseBlocks(read('../../../../docs/design/canvas/kit.css'));
const android = parseBlocks(read('../../../../docs/design/canvas/android.css'));
const tokens = parseBlocks(read('./tokens.css'));
const material = parseBlocks(read('./material.css'));
const ionicMap = parseBlocks(read('./ionic-map.css'));

const DARK_MEDIA = '@media (prefers-color-scheme: dark)';

/** `--bg` becomes `--mp-bg`. */
const prefixed = (vars: Record<string, string>) =>
  Object.fromEntries(Object.entries(vars).map(([k, v]) => [k.replace(/^--/, '--mp-'), v]));

const kitLight = prefixed(customProps(findBlock(kit, '.s')!));
const kitDark = prefixed(customProps(findBlock(kit, '.s:not(.light)')!));
const mdLight = prefixed(customProps(findBlock(android, '.s.m')!));
const mdDark = prefixed(customProps(findBlock(android, '.s.m:not(.light)')!));

function pick(decls: Record<string, string> | undefined, keys: string[]) {
  expect(decls, 'selector block exists').toBeDefined();
  return Object.fromEntries(keys.map((k) => [k, decls![k]]));
}

describe('kit.css tokens', () => {
  it('reads the kit (sanity: the files define the expected token sets)', () => {
    expect(Object.keys(kitLight)).toContain('--mp-pine');
    expect(Object.keys(kitDark).length).toBeGreaterThan(30);
    expect(mdLight).toMatchObject({ '--mp-bg': '#F4F7F5' });
  });

  it('light tokens: :root equals kit.css .s', () => {
    expect(pick(findBlock(tokens, ':root'), Object.keys(kitLight))).toEqual(kitLight);
  });

  it('dark tokens for System appearance: the media block equals kit.css .s:not(.light)', () => {
    const decls = findBlock(tokens, ':root:not(.theme-light)', DARK_MEDIA);
    expect(pick(decls, Object.keys(kitDark))).toEqual(kitDark);
  });

  it('dark tokens for Appearance = Dark: :root.theme-dark equals kit.css .s:not(.light)', () => {
    expect(pick(findBlock(tokens, ':root.theme-dark'), Object.keys(kitDark))).toEqual(kitDark);
  });
});

describe('android.css tokens', () => {
  it('md light: :root.md equals android.css .s.m', () => {
    expect(pick(findBlock(material, ':root.md'), Object.keys(mdLight))).toEqual(mdLight);
  });

  it('md dark (System): the media block equals android.css .s.m:not(.light)', () => {
    const decls = findBlock(material, ':root.md:not(.theme-light)', DARK_MEDIA);
    expect(pick(decls, Object.keys(mdDark))).toEqual(mdDark);
  });

  it('md dark (Appearance = Dark): :root.md.theme-dark equals android.css .s.m:not(.light)', () => {
    expect(pick(findBlock(material, ':root.md.theme-dark'), Object.keys(mdDark))).toEqual(mdDark);
  });
});

describe('Ionic variable map', () => {
  const hexToRgb = (hex: string) =>
    [0, 2, 4].map((o) => parseInt(hex.slice(1 + o, 3 + o), 16)).join(', ');

  it('points the Ionic variables at the tokens', () => {
    const root = findBlock(ionicMap, ':root')!;
    expect(root['--ion-background-color']).toBe('var(--mp-bg)');
    expect(root['--ion-text-color']).toBe('var(--mp-ink)');
    expect(root['--ion-color-primary']).toBe('var(--mp-pine)');
    expect(root['--ion-color-primary-contrast']).toBe('var(--mp-onpine)');
    expect(root['--ion-color-danger']).toBe('var(--mp-danger)');
    expect(root['--ion-color-medium']).toBe('var(--mp-ink2)');
    expect(root['--ion-card-background']).toBe('var(--mp-card)');
    expect(root['--ion-item-background']).toBe('var(--mp-card)');
    expect(root['--ion-item-border-color']).toBe('var(--mp-line)');
    expect(root['--ion-border-color']).toBe('var(--mp-line)');
    expect(root['--ion-toolbar-background']).toBe('var(--mp-bg)');
    expect(root['--ion-tab-bar-background']).toBe('var(--mp-tabbg)');
    expect(root['--ion-tab-bar-color']).toBe('var(--mp-ink2)');
    expect(root['--ion-tab-bar-color-selected']).toBe('var(--mp-pine)');
    expect(findBlock(ionicMap, ':root.md')!['--ion-tab-bar-background']).toBe('var(--mp-nbar)');
    expect(findBlock(ionicMap, 'ion-modal')!['--background']).toBe('var(--mp-sheet)');
    const toast = findBlock(ionicMap, 'ion-toast')!;
    expect(toast['--background']).toBe('var(--mp-toastb)');
    expect(toast['--color']).toBe('var(--mp-toastt)');
    expect(toast['--button-color']).toBe('var(--mp-toasta)');
  });

  it('keeps the -rgb companions in step with the token values, in every theme and mode', () => {
    const cases: [string, string, Record<string, string>][] = [
      [':root', '', kitLight],
      [':root.md', '', { ...kitLight, ...mdLight }],
      [':root.theme-dark', '', kitDark],
      [':root.md.theme-dark', '', { ...kitDark, ...mdDark }],
      [':root:not(.theme-light)', DARK_MEDIA, kitDark],
      [':root.md:not(.theme-light)', DARK_MEDIA, { ...kitDark, ...mdDark }],
    ];
    for (const [selector, media, t] of cases) {
      const decls = findBlock(ionicMap, selector, media)!;
      expect(decls, selector).toBeDefined();
      expect(decls['--ion-background-color-rgb'], selector).toBe(hexToRgb(t['--mp-bg']!));
      expect(decls['--ion-text-color-rgb'], selector).toBe(hexToRgb(t['--mp-ink']!));
      expect(decls['--ion-color-primary-rgb'], selector).toBe(hexToRgb(t['--mp-pine']!));
      expect(decls['--ion-color-primary-contrast-rgb'], selector).toBe(hexToRgb(t['--mp-onpine']!));
      expect(decls['--ion-color-danger-rgb'], selector).toBe(hexToRgb(t['--mp-danger']!));
      expect(decls['--ion-color-medium-rgb'], selector).toBe(hexToRgb(t['--mp-ink2']!));
    }
  });

  it('does not import Ionic dark palettes', () => {
    const main = readFileSync(new URL('../../main.tsx', import.meta.url), 'utf-8');
    expect(main).not.toMatch(/ionic\/react\/css\/palettes/);
  });
});
