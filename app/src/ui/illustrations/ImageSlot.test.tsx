// SPDX-License-Identifier: GPL-3.0-only
import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { IllustrationId } from '../../domain/types';
import { initI18n, setLanguage } from '../../i18n';
import { applyAppearance } from '../theme/appearance';
import { ImageSlot, slotPhoto } from './ImageSlot';
import { ILLUSTRATIONS, PHOTOS, productIllustration, type PhotoId } from './registry';

const IDS = Object.keys(ILLUSTRATIONS) as IllustrationId[];
const DELIVERED = Object.fromEntries(
  IDS.map((id) => [id, { light: ILLUSTRATIONS[id].light, dark: ILLUSTRATIONS[id].dark }]),
);

/** Puts the registry in the state where an asset is missing (the fallback path). */
function withoutAssets(...ids: IllustrationId[]) {
  for (const id of ids) {
    ILLUSTRATIONS[id].light = null;
    ILLUSTRATIONS[id].dark = null;
  }
}

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  for (const id of IDS) Object.assign(ILLUSTRATIONS[id], DELIVERED[id]);
  applyAppearance('system');
  await setLanguage('en');
});

describe('illustration registry', () => {
  it('has every IllustrationId with a light and a dark SVG file', () => {
    expect(IDS.sort()).toEqual(
      [
        'goBag',
        'waterTank',
        'bottledWater',
        'cans',
        'riceBucket',
        'firstAidKit',
        'batteries',
        'headlamp',
        'radio',
        'stove',
        'waterFilter',
        'clipboard',
        'petFood',
        'toolbox',
      ].sort(),
    );
    for (const id of IDS) {
      expect(ILLUSTRATIONS[id].light).toMatch(new RegExp(`${id}-light.*\\.svg`));
      expect(ILLUSTRATIONS[id].dark).toMatch(new RegExp(`${id}-dark.*\\.svg`));
      expect(ILLUSTRATIONS[id].light).not.toMatch(/^data:/);
      expect(ILLUSTRATIONS[id].fallbackIcon).toBeTruthy();
    }
  });

  it('only the Welcome hero (goBag) is not decorative', () => {
    expect(IDS.filter((id) => !ILLUSTRATIONS[id].decorative)).toEqual(['goBag']);
  });

  it('maps a self-filled container to waterTank, else the category illustration', () => {
    expect(
      productIllustration({ kind: 'waterContainer' }, { illustrationId: 'bottledWater' }),
    ).toBe('waterTank');
    expect(productIllustration({ kind: 'standard' }, { illustrationId: 'cans' })).toBe('cans');
  });
});

describe('ImageSlot', () => {
  it('renders the fallback tile with the fallback icon while the asset is null, at the same size', () => {
    withoutAssets('cans');
    render(<ImageSlot id="cans" size="tile" />);
    const slot = screen.getByTestId('image-slot-fallback');
    expect(slot).toHaveStyle({ width: '72px', height: '72px' });
    expect(slot.querySelector('svg[data-icon="can"]')).not.toBeNull();
    expect(slot).toHaveAttribute('aria-hidden', 'true'); // cans is decorative
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('reserves the box for every size', () => {
    const sizes = {
      hero: '240px',
      empty: '160px',
      tileL: '96px',
      tile: '72px',
      tileS: '56px',
      row: '40px',
    } as const;
    for (const [size, height] of Object.entries(sizes)) {
      const { container, unmount } = render(
        <ImageSlot id="toolbox" size={size as keyof typeof sizes} />,
      );
      expect(container.querySelector('img')).toHaveStyle({ height });
      expect(container.querySelector('img')).not.toHaveAttribute('data-photo');
      unmount();
    }
    withoutAssets('toolbox');
    for (const [size, height] of Object.entries(sizes)) {
      const { unmount } = render(<ImageSlot id="toolbox" size={size as keyof typeof sizes} />);
      expect(screen.getByTestId('image-slot-fallback')).toHaveStyle({ height });
      unmount();
    }
  });

  it('gives a non-decorative slot an accessible name from the illustrations namespace', async () => {
    // goBag is the one non-decorative registry entry; `photo={false}` keeps the drawing.
    render(<ImageSlot id="goBag" size="hero" photo={false} />);
    expect(screen.getByRole('img', { name: 'A packed go bag' })).toBeInTheDocument();
    await act(async () => {
      await setLanguage('pt-PT');
    });
    expect(
      screen.getByRole('img', { name: 'Uma mochila de emergência pronta' }),
    ).toBeInTheDocument();
  });

  it('the decorative prop overrides the registry', () => {
    render(<ImageSlot id="goBag" size="hero" decorative />);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders the light asset in light and the dark asset in dark, as a lazy <img> for tiles', () => {
    ILLUSTRATIONS.cans.light = '/assets/cans-light.svg';
    ILLUSTRATIONS.cans.dark = '/assets/cans-dark.svg';
    applyAppearance('light');
    const { container } = render(<ImageSlot id="cans" size="row" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/assets/cans-light.svg');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(screen.queryByTestId('image-slot-fallback')).toBeNull();

    act(() => applyAppearance('dark'));
    expect(container.querySelector('img')).toHaveAttribute('src', '/assets/cans-dark.svg');
  });

  it('falls back for one theme when only the other theme has an asset', () => {
    withoutAssets('cans');
    ILLUSTRATIONS.cans.light = '/assets/cans-light.svg';
    applyAppearance('dark');
    render(<ImageSlot id="cans" size="tile" />);
    expect(screen.getByTestId('image-slot-fallback')).toBeInTheDocument();
  });
});

describe('hero photographs (section 13.6)', () => {
  const PHOTO_IDS = Object.keys(PHOTOS) as PhotoId[];

  it('every photograph is bundled as WebP files, the 320 px one first', () => {
    expect(PHOTO_IDS.sort()).toEqual(
      [
        'welcome',
        'goBag',
        'water',
        'riceBucket',
        'clipboard',
        'headlamp',
        'firstAidKit',
        'bottledWater',
        'waterTank',
        'cans',
        'stove',
        'petFood',
      ].sort(),
    );
    for (const id of PHOTO_IDS) {
      expect(PHOTOS[id].src).toMatch(new RegExp(`${id}-320.*\\.webp`));
      expect(PHOTOS[id].src).not.toMatch(/^(data:|https?:)/);
      expect(PHOTOS[id].srcSet).toMatch(/ 320w/);
    }
    expect(PHOTOS.goBag.srcSet).toMatch(/^[^,]*goBag-320[^,]* 320w$/);
    expect(PHOTOS.welcome.srcSet).toMatch(/ 320w, .* 640w$/);
    expect(PHOTOS.water.srcSet).toMatch(/ 320w, .* 480w$/);
  });

  it('shows a photograph at hero and empty, at tile only on request, and never in a row', () => {
    expect(slotPhoto('goBag', 'hero')).toBe('welcome');
    expect(slotPhoto('riceBucket', 'empty')).toBe('riceBucket');
    expect(slotPhoto('firstAidKit', 'tile')).toBeNull();
    expect(slotPhoto('firstAidKit', 'tile', true)).toBe('firstAidKit');
    expect(slotPhoto('clipboard', 'tile', 'headlamp')).toBe('headlamp');
    expect(slotPhoto('cans', 'empty', 'clipboard')).toBe('clipboard');
    expect(slotPhoto('firstAidKit', 'row', true)).toBeNull();
    expect(slotPhoto('firstAidKit', 'row', 'firstAidKit')).toBeNull();
    expect(slotPhoto('goBag', 'hero', false)).toBeNull();
    // No photograph for this id: the drawing stays, whatever the size.
    expect(slotPhoto('toolbox', 'empty')).toBeNull();
    expect(slotPhoto('toolbox', 'tile', true)).toBeNull();
  });

  it('renders a square, sized, async-decoded responsive <img> with no layout shift', () => {
    const { container } = render(<ImageSlot id="goBag" size="hero" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('data-photo', 'welcome');
    expect(img).toHaveAttribute('src', PHOTOS.welcome.src);
    expect(img).toHaveAttribute('srcset', PHOTOS.welcome.srcSet);
    expect(img).toHaveAttribute('sizes', '240px');
    expect(img).toHaveAttribute('width', '240');
    expect(img).toHaveAttribute('height', '240');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).not.toHaveAttribute('loading');
    expect(img).toHaveStyle({ width: '240px', height: '240px' });
    expect(img).toHaveClass('mp-slot--photo');
  });

  it('is one file for both themes', () => {
    applyAppearance('light');
    const { container } = render(<ImageSlot id="riceBucket" size="empty" />);
    const light = container.querySelector('img')!.getAttribute('src');
    act(() => applyAppearance('dark'));
    expect(container.querySelector('img')).toHaveAttribute('src', light);
  });

  it('a photo tile is lazy and keeps the 72 px box', () => {
    const { container } = render(<ImageSlot id="cans" size="tile" decorative photo />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('data-photo', 'cans');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('sizes', '72px');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveStyle({ width: '72px', height: '72px' });
  });

  it('names the Welcome photograph for assistive technology, in the chosen language', async () => {
    render(<ImageSlot id="goBag" size="hero" />);
    expect(
      screen.getByRole('img', {
        name: 'A packed go bag beside stacked water jerricans and a first aid kit',
      }),
    ).toBeInTheDocument();
    await act(async () => {
      await setLanguage('pt-PT');
    });
    expect(
      screen.getByRole('img', {
        name: 'Uma mochila de emergência pronta ao lado de jerricans de água empilhados e de um kit de primeiros socorros',
      }),
    ).toBeInTheDocument();
  });

  it('goBag resolves to its own photograph, not the Welcome scene, when asked for', () => {
    expect(slotPhoto('goBag', 'hero')).toBe('welcome');
    expect(slotPhoto('goBag', 'tile')).toBeNull();
    expect(slotPhoto('goBag', 'tile', 'goBag')).toBe('goBag');
    expect(slotPhoto('goBag', 'empty', 'goBag')).toBe('goBag');
    expect(PHOTOS.goBag.src).toMatch(/goBag-320.*\.webp/);
  });

  it('has an alt text for every photograph in en and pt-PT', async () => {
    for (const lng of ['en', 'pt-PT'] as const) {
      await setLanguage(lng);
      for (const id of PHOTO_IDS) {
        // `id` may be a scene (welcome, water): any slot id works, the photograph is named by `photo`.
        const { container, unmount } = render(
          <ImageSlot id="clipboard" size="empty" photo={id} decorative={false} />,
        );
        const alt = container.querySelector('img')!.getAttribute('alt');
        expect(alt, `${lng} ${id}`).toBeTruthy();
        expect(alt, `${lng} ${id}`).not.toBe(PHOTOS[id].altKey);
        unmount();
      }
    }
  });
});

describe('photo tiles (docs/design/photo-tiles.md)', () => {
  const EDGES = { tileS: 56, tile: 72, tileL: 96 } as const;

  it.each(Object.entries(EDGES))('%s renders a %i px photograph box, only on request', (size, edge) => {
    const tileSize = size as keyof typeof EDGES;
    const { container, unmount } = render(<ImageSlot id="cans" size={tileSize} photo decorative />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('data-photo', 'cans');
    expect(img).toHaveAttribute('width', String(edge));
    expect(img).toHaveAttribute('height', String(edge));
    expect(img).toHaveAttribute('sizes', `${edge}px`);
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveStyle({ width: `${edge}px`, height: `${edge}px` });
    unmount();
    // Without `photo` the drawing stays.
    const plain = render(<ImageSlot id="cans" size={tileSize} />);
    expect(plain.container.querySelector('img')).not.toHaveAttribute('data-photo');
    expect(plain.container.querySelector('img')).toHaveStyle({ width: `${edge}px` });
  });

  it('is decorative: alt="" and aria-hidden', () => {
    const { container } = render(<ImageSlot id="bottledWater" size="tileS" photo decorative />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
  });

  it('never shows a photograph in a row', () => {
    const { container } = render(<ImageSlot id="cans" size="row" photo decorative />);
    expect(container.querySelector('img')).not.toHaveAttribute('data-photo');
  });

  it('falls back to the drawing at the same size when the id has no photograph', () => {
    for (const [size, edge] of Object.entries(EDGES)) {
      const { container, unmount } = render(
        <ImageSlot id="toolbox" size={size as keyof typeof EDGES} photo decorative />,
      );
      const img = container.querySelector('img')!;
      expect(img).not.toHaveAttribute('data-photo');
      expect(img.getAttribute('src')).toMatch(/toolbox-(light|dark)/);
      expect(img).toHaveStyle({ width: `${edge}px`, height: `${edge}px` });
      unmount();
    }
  });

  it('shows the fallback icon tile at the tile sizes when the drawing is missing too', () => {
    withoutAssets('toolbox');
    const { unmount } = render(<ImageSlot id="toolbox" size="tileS" photo decorative />);
    expect(screen.getByTestId('image-slot-fallback')).toHaveStyle({ width: '56px', height: '56px' });
    unmount();
    render(<ImageSlot id="toolbox" size="tileL" photo decorative />);
    expect(screen.getByTestId('image-slot-fallback')).toHaveStyle({ width: '96px', height: '96px' });
  });
});
