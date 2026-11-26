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
    const sizes = { hero: '240px', empty: '160px', tile: '72px', row: '40px' } as const;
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
});
