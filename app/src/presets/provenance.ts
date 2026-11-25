// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — where each country-preset value comes from (task T6, docs/presets.md).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { CountryPreset } from '../domain/types';

/**
 * Origin of one preset value.
 *
 * - `official`: the value is stated in the preset's official source. Allowed only when
 *   `preset.source` is set; `quotePt` is the exact wording of the source, `quoteEn` a translation.
 * - `pendingVerification`: the value is taken from a candidate official document that has not
 *   been read verbatim yet. Allowed only while `preset.source` is `null`, so the app makes no
 *   official claim for it.
 * - `appDefault`: an editable MyPrepstock default, not official guidance.
 */
export type Provenance =
  | { kind: 'official'; sourceUrl: string; quotePt: string; quoteEn: string; note?: string }
  | { kind: 'pendingVerification'; candidateSourceUrl: string; note: string }
  | { kind: 'appDefault'; note: string };

export interface PresetProvenance {
  waterMlPerPersonPerDay: Provenance;
  targetDays: Provenance;
  /** Whether the item belongs on the list at all. Keyed by `EssentialItem.id`. */
  essentials: Record<string, Provenance>;
  /** The needed quantity (`base`, `perPerson`) of each `linkedProducts` item. */
  quantities: Record<string, Provenance>;
}

/** What a country data file default-exports. `index.ts` picks these up automatically. */
export interface PresetDefinition {
  preset: CountryPreset;
  provenance: PresetProvenance;
}
