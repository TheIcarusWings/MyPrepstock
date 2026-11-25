// SPDX-License-Identifier: GPL-3.0-only
// Illustration registry: docs/architecture.md section 13.1. Task T30 delivers the SVG files; until
// then every asset is `null` and ImageSlot renders the fallback icon. T30 fills `light` / `dark`
// with Vite asset imports and may add ids, but must not rename these.
import type { Category, IllustrationId, Product } from '../../domain/types';
import type { IconName } from '../components/Icon';

export interface IllustrationEntry {
  /** Bundled asset URLs (Vite imports), or null until T30 delivers. */
  light: string | null;
  dark: string | null;
  /** i18n key in the `illustrations` namespace; ignored when decorative. */
  altKey: string;
  /** True = hidden from assistive technology (alt=""). */
  decorative: boolean;
  /** Fallback icon name from the app's icon set. */
  fallbackIcon: IconName;
}

function entry(
  altKey: IllustrationId,
  fallbackIcon: IconName,
  decorative = true,
): IllustrationEntry {
  return { light: null, dark: null, altKey, decorative, fallbackIcon };
}

export const ILLUSTRATIONS: Record<IllustrationId, IllustrationEntry> = {
  // The Welcome hero is the one slot that is not decorative (section 13.3).
  goBag: entry('goBag', 'bag', false),
  waterTank: entry('waterTank', 'tank'),
  bottledWater: entry('bottledWater', 'water'),
  cans: entry('cans', 'can'),
  riceBucket: entry('riceBucket', 'bucket'),
  firstAidKit: entry('firstAidKit', 'firstAid'),
  batteries: entry('batteries', 'battery'),
  headlamp: entry('headlamp', 'light'),
  radio: entry('radio', 'radio'),
  stove: entry('stove', 'flame'),
  waterFilter: entry('waterFilter', 'filter'),
  clipboard: entry('clipboard', 'clipboard'),
  petFood: entry('petFood', 'paw'),
  toolbox: entry('toolbox', 'toolbox'),
};

/** Section 13.4: `waterTank` for a self-filled container, else the category's illustration. */
export function productIllustration(
  product: Pick<Product, 'kind'>,
  category: Pick<Category, 'illustrationId'>,
): IllustrationId {
  return product.kind === 'waterContainer' ? 'waterTank' : category.illustrationId;
}
