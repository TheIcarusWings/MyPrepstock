// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — "Other / custom" preset (task T6). Neutral app defaults; no official claims.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { CountryPreset } from '../domain/types';
import type { PresetDefinition } from './provenance';

const preset: CountryPreset = {
  id: 'custom',
  countryCode: null,
  nameKey: 'custom.name',
  waterMlPerPersonPerDay: 3000,
  targetDays: 7,
  essentials: [
    { id: 'water', labelKey: 'essentials.water.label', categoryId: 'cat_water', base: 0, perPerson: 0, rule: { kind: 'waterTarget' }, illustrationId: 'bottledWater', group: 'supplies', expires: true, unit: 'unit', shop: true },
    { id: 'food', labelKey: 'essentials.food.label', categoryId: 'cat_food', base: 0, perPerson: 0, rule: { kind: 'foodTarget' }, illustrationId: 'cans', group: 'supplies', expires: true, unit: 'unit', shop: true },
    { id: 'firstAidKit', labelKey: 'essentials.firstAidKit.label', categoryId: 'cat_medicine', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'firstAidKit', group: 'firstAid', expires: true, unit: 'kit', shop: true },
    { id: 'medication', labelKey: 'essentials.medication.label', categoryId: 'cat_medicine', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'firstAid', expires: true, unit: 'box', shop: true },
    { id: 'torch', labelKey: 'essentials.torch.label', categoryId: 'cat_light_power', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'headlamp', group: 'lightPower', expires: false, unit: 'unit', shop: true },
    { id: 'radio', labelKey: 'essentials.radio.label', categoryId: 'cat_light_power', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'radio', group: 'lightPower', expires: false, unit: 'unit', shop: true },
    { id: 'hygiene', labelKey: 'essentials.hygiene.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'personal', expires: true, unit: 'unit', shop: true },
    { id: 'documents', labelKey: 'essentials.documents.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'clipboard', group: 'documents', expires: false, unit: 'unit', shop: false },
  ],
  kit: [],
  kitNameKey: 'custom.kitName',
  source: null,
  disclaimerKey: null,
};

/** G 3.5: the custom preset's own linked essentials, in this order (app defaults). */
const KIT_IDS = ['firstAidKit', 'medication', 'torch', 'radio', 'hygiene', 'documents'];
preset.kit = KIT_IDS.map((id) => {
  const item = preset.essentials.find((e) => e.id === id);
  if (!item) throw new Error(`presets/custom: kit line ${id} is not an essential`);
  return item;
});

const note = 'Neutral MyPrepstock default for the "Other / custom" preset; not official guidance.';
const d = { kind: 'appDefault', note } as const;

const definition: PresetDefinition = {
  preset,
  provenance: {
    waterMlPerPersonPerDay: d,
    targetDays: d,
    essentials: Object.fromEntries(preset.essentials.map((e) => [e.id, d])),
    quantities: Object.fromEntries(
      preset.essentials.filter((e) => e.rule.kind === 'linkedProducts').map((e) => [e.id, d]),
    ),
  },
};

export default definition;
