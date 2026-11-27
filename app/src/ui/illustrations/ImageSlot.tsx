// SPDX-License-Identifier: GPL-3.0-only
// ImageSlot: docs/architecture.md section 13.2. Renders the bundled illustration for the resolved
// theme, or, while an asset is `null` (until T30), a neutral tile with the fallback icon at the same
// outer size, so the layout never shifts when the assets arrive.
// At the hero moments (section 13.6) it renders a bundled photograph instead: always at the `hero`
// and `empty` sizes when the illustration has one, at the tile sizes (`tileS`, `tile`, `tileL`) only
// where the screen asks for it, and never at `row`, where a photograph turns muddy.
import { useTranslation } from 'react-i18next';
import type { IllustrationId } from '../../domain/types';
import { Icon } from '../components/Icon';
import { useResolvedTheme } from '../hooks/useResolvedTheme';
import { ILLUSTRATIONS, PHOTOS, type IllustrationAltKey, type PhotoId } from './registry';
import './ImageSlot.css';

export type ImageSlotSize = 'hero' | 'empty' | 'tileL' | 'tile' | 'tileS' | 'row';

export interface ImageSlotProps {
  id: IllustrationId;
  /** hero ≈ 240 px tall · empty ≈ 160 px · tileL = 96 px · tile = 72 px · tileS = 56 px · row = 40 px (all square) */
  size: ImageSlotSize;
  /** Overrides the registry's decorative flag for this use. */
  decorative?: boolean;
  /**
   * The photograph variant (section 13.6). Unset: the illustration's own photograph at `hero` and
   * `empty`, the drawing at the tile sizes and `row`. `true`: also at the tile sizes. A `PhotoId`: that photograph
   * instead of the illustration's own. `false`: always the drawing. `row` never shows a photograph.
   */
  photo?: boolean | PhotoId;
  /**
   * `portrait`: the photograph in a taller 4:5 frame that fills its container's width (the desktop
   * Welcome hero, docs/design/desktop-web.md §4.7, owner decision 10). The square cut-out keeps its
   * whole picture, sitting on the floor of the panel (`object-fit: contain`, bottom), so no new
   * image is needed. Only with a photograph.
   */
  frame?: 'portrait';
}

const BOX: Record<ImageSlotSize, { width: number | string; height: number; icon: number }> = {
  hero: { width: '100%', height: 240, icon: 96 },
  empty: { width: '100%', height: 160, icon: 72 },
  tileL: { width: 96, height: 96, icon: 44 },
  tile: { width: 72, height: 72, icon: 32 },
  tileS: { width: 56, height: 56, icon: 26 },
  row: { width: 40, height: 40, icon: 22 },
};

/** Rendered edge of a photograph, px: it is square, as tall as the slot. */
const PHOTO_EDGE: Record<ImageSlotSize, number> = {
  hero: 240,
  empty: 160,
  tileL: 96,
  tile: 72,
  tileS: 56,
  row: 40,
};

const isTile = (size: ImageSlotSize) => size === 'tileL' || size === 'tile' || size === 'tileS';

/** The photograph a slot shows, or null for the drawing. */
export function slotPhoto(
  id: IllustrationId,
  size: ImageSlotSize,
  photo?: boolean | PhotoId,
): PhotoId | null {
  if (size === 'row' || photo === false) return null;
  if (typeof photo === 'string') return photo;
  if (isTile(size) && photo !== true) return null;
  return ILLUSTRATIONS[id].photo;
}

export function ImageSlot({ id, size, decorative, photo, frame }: ImageSlotProps) {
  const { t } = useTranslation('illustrations');
  const theme = useResolvedTheme();
  const entry = ILLUSTRATIONS[id];
  const box = BOX[size];
  const src = theme === 'dark' ? entry.dark : entry.light;
  const isDecorative = decorative ?? entry.decorative;
  const photoId = slotPhoto(id, size, photo);
  const altKey: IllustrationAltKey = photoId
    ? PHOTOS[photoId].altKey
    : (entry.altKey as IllustrationId);
  const label = isDecorative ? undefined : t(altKey);
  const style = { width: box.width, height: box.height };

  if (photoId && frame === 'portrait') {
    return (
      <img
        className={`mp-slot mp-slot--${size} mp-slot--photo mp-slot--portrait`}
        src={PHOTOS[photoId].src}
        srcSet={PHOTOS[photoId].srcSet}
        sizes="(min-width: 1280px) 480px, 40vw"
        alt={isDecorative ? '' : (label ?? '')}
        {...(isDecorative ? { 'aria-hidden': true } : {})}
        width={480}
        height={600}
        decoding="async"
        data-photo={photoId}
      />
    );
  }

  if (photoId) {
    // One transparent WebP for both themes; the panel is the element's CSS background. The box is
    // reserved by width/height, so nothing shifts while it decodes.
    const edge = PHOTO_EDGE[size];
    return (
      <img
        className={`mp-slot mp-slot--${size} mp-slot--photo`}
        style={{ width: edge, height: edge }}
        src={PHOTOS[photoId].src}
        srcSet={PHOTOS[photoId].srcSet}
        sizes={`${edge}px`}
        alt={isDecorative ? '' : (label ?? '')}
        {...(isDecorative ? { 'aria-hidden': true } : {})}
        width={edge}
        height={edge}
        loading={isTile(size) ? 'lazy' : undefined}
        decoding="async"
        data-photo={photoId}
      />
    );
  }

  if (src === null) {
    return (
      <div
        className={`mp-slot mp-slot--${size} mp-slot--fallback`}
        style={style}
        data-testid="image-slot-fallback"
        {...(isDecorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
      >
        <Icon name={entry.fallbackIcon} size={box.icon} />
      </div>
    );
  }

  return (
    <img
      className={`mp-slot mp-slot--${size}`}
      style={style}
      src={src}
      alt={isDecorative ? '' : (label ?? '')}
      {...(isDecorative ? { 'aria-hidden': true } : {})}
      width={typeof box.width === 'number' ? box.width : undefined}
      height={box.height}
      loading={size === 'row' || isTile(size) ? 'lazy' : undefined}
      decoding="async"
    />
  );
}
