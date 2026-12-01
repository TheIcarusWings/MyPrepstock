// SPDX-License-Identifier: GPL-3.0-only
// The line icon of an essentials checklist line (docs/design/add-essentials.md E 5.5, E 16 Q10: line
// icons for now). Shared by the bag's kit rows, the essentials picker and the add flow's line card.
import type { EssentialItem } from '../../domain/types';
import type { IconName } from './Icon';

export function essentialIcon(item: Pick<EssentialItem, 'id' | 'categoryId' | 'rule'>): IconName {
  if (item.rule.kind === 'waterTarget') return 'water';
  if (item.rule.kind === 'foodTarget') return 'tank';
  switch (item.categoryId) {
    case 'cat_medicine':
      return 'firstAid';
    case 'cat_light_power':
      return item.id === 'radio' ? 'radio' : item.id === 'powerBank' ? 'battery' : 'light';
    default:
      return item.id === 'documents' || item.id === 'contacts' ? 'clipboard' : 'toolbox';
  }
}
