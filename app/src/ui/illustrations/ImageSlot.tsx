// SPDX-License-Identifier: GPL-3.0-only
// ImageSlot: docs/architecture.md section 13.2. Renders the bundled illustration for the resolved
// theme, or, while an asset is `null` (until T30), a neutral tile with the fallback icon at the same
// outer size, so the layout never shifts when the assets arrive.
import { useTranslation } from 'react-i18next';
import type { IllustrationId } from '../../domain/types';
import { Icon } from '../components/Icon';
import { useResolvedTheme } from '../hooks/useResolvedTheme';
import { ILLUSTRATIONS } from './registry';
import './ImageSlot.css';

export type ImageSlotSize = 'hero' | 'empty' | 'tile' | 'row';

export interface ImageSlotProps {
  id: IllustrationId;
  /** hero ≈ 240 px tall · empty ≈ 160 px · tile = 72 px square · row = 40 px square */
  size: ImageSlotSize;
  /** Overrides the registry's decorative flag for this use. */
  decorative?: boolean;
}

const BOX: Record<ImageSlotSize, { width: number | string; height: number; icon: number }> = {
  hero: { width: '100%', height: 240, icon: 96 },
  empty: { width: '100%', height: 160, icon: 72 },
  tile: { width: 72, height: 72, icon: 32 },
  row: { width: 40, height: 40, icon: 22 },
};

export function ImageSlot({ id, size, decorative }: ImageSlotProps) {
  const { t } = useTranslation('illustrations');
  const theme = useResolvedTheme();
  const entry = ILLUSTRATIONS[id];
  const box = BOX[size];
  const src = theme === 'dark' ? entry.dark : entry.light;
  const isDecorative = decorative ?? entry.decorative;
  const label = isDecorative ? undefined : t(entry.altKey as IllustrationId);
  const style = { width: box.width, height: box.height };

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
      loading={size === 'row' || size === 'tile' ? 'lazy' : undefined}
      decoding="async"
    />
  );
}
