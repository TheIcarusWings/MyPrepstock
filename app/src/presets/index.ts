// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — country preset registry (task T6, architecture.md §4.15 and §14.6).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
//
// Every `presets/<id>.ts` file whose default export is a `PresetDefinition` is registered
// automatically, so adding a country needs only a new data file plus its strings in
// `i18n/locales/*/presets.json`. See docs/presets.md, "How to add a country".

import type { CountryPreset } from '../domain/types';
import type { PresetDefinition, PresetProvenance } from './provenance';

export type { PresetDefinition, PresetProvenance, Provenance } from './provenance';

/** Used when no preset is chosen yet or a stored id is unknown (e.g. data from a newer version). */
export const FALLBACK_PRESET_ID = 'custom';

const modules = import.meta.glob<{ default?: PresetDefinition }>(
  ['./*.ts', '!./index.ts', '!./provenance.ts', '!./*.test.ts'],
  { eager: true },
);

function isDefinition(value: unknown): value is PresetDefinition {
  const v = value as PresetDefinition | undefined;
  return !!v && typeof v === 'object' && !!v.preset && typeof v.preset.id === 'string' && !!v.provenance;
}

const definitions: PresetDefinition[] = Object.values(modules)
  .map((m) => m.default)
  .filter(isDefinition)
  // Countries in id order, then the custom preset (countryCode null) last.
  .sort((a, b) => {
    const ac = a.preset.countryCode === null ? 1 : 0;
    const bc = b.preset.countryCode === null ? 1 : 0;
    return ac - bc || a.preset.id.localeCompare(b.preset.id);
  });

const byId = new Map(definitions.map((d) => [d.preset.id, d]));

/** All presets: countries first (by id), "Other / custom" last. */
export function listPresets(): CountryPreset[] {
  return definitions.map((d) => d.preset);
}

export function hasPreset(id: string): boolean {
  return byId.has(id);
}

/** The preset with this id, or the custom preset when the id is unknown. */
export function getPreset(id: string): CountryPreset {
  const d = byId.get(id) ?? byId.get(FALLBACK_PRESET_ID);
  if (!d) throw new Error('presets: the custom preset is missing');
  return d.preset;
}

/** Where each value of a preset comes from (official, pending verification, app default). */
export function getPresetProvenance(id: string): PresetProvenance | undefined {
  return byId.get(id)?.provenance;
}
