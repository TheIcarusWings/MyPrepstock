// SPDX-License-Identifier: GPL-3.0-only
// The checklist an essentials screen works on (docs/design/add-essentials.md E 5.1): At home, the
// preset's home checklist through `useEssentials()`; a bag, that bag's kit list through
// `useBagReadiness(bagId).kit`. A bag id that is not a live bag with a kit list falls back to At home.
// No new maths: the same numbers as the Dashboard.
import { useMemo } from 'react';
import type { CountryPreset, EssentialStatus, LiveBag } from '../../domain/types';
import { getPreset } from '../../presets';
import { useInventory } from './useInventory';
import { useBagReadiness, useBags, useEssentials } from './useReadiness';

export interface EssentialsScopeView {
  /** `null`: At home. */
  bag: LiveBag | null;
  statuses: EssentialStatus[];
  met: number;
  total: number;
  preset: CountryPreset;
  /** Live bags with a kit list: the picker's scope segments (E 5.2 item 2). */
  kitBags: LiveBag[];
}

export function useEssentialsScope(bagId: string | null): EssentialsScopeView | undefined {
  const inventory = useInventory();
  const home = useEssentials();
  const bag = useBagReadiness(bagId);
  const bags = useBags();
  return useMemo(() => {
    if (!inventory || !home || !bags || bag === undefined) return undefined;
    const preset = getPreset(inventory.settings.countryPresetId);
    const kitBags = bags.filter((b) => b.checklist === 'preset' && preset.kit.length > 0);
    const kit = bag?.readiness.kit ?? null;
    if (bag && kit)
      return {
        bag: bag.bag,
        statuses: kit.statuses,
        met: kit.met,
        total: kit.total,
        preset,
        kitBags,
      };
    return {
      bag: null,
      statuses: home.statuses,
      met: home.met,
      total: home.total,
      preset,
      kitBags,
    };
  }, [inventory, home, bag, bags]);
}
