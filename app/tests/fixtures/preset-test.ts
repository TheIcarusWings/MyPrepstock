// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — a TEST-ONLY country preset used by domain tests (architecture.md §8.11).
// It is not official guidance and not the Portugal preset (task T6 owns real presets).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { BuiltInCategoryId, CountryPreset, EssentialItem, IllustrationId } from '../../src/domain/types';

const item = (
  id: string,
  categoryId: BuiltInCategoryId,
  base: number,
  perPerson: number,
  illustrationId: IllustrationId | null,
): EssentialItem => ({
  id,
  labelKey: `test.${id}`,
  categoryId,
  base,
  perPerson,
  rule: { kind: 'linkedProducts' },
  illustrationId,
  group: categoryId === 'cat_medicine' ? 'firstAid' : categoryId === 'cat_light_power' ? 'lightPower' : 'safety',
  expires: categoryId === 'cat_medicine',
  unit: 'unit',
  shop: true,
});

/** Eight items. With the sample household six are met; the radio and the whistle have no stock. */
export const testPreset: CountryPreset = {
  id: 'test',
  countryCode: null,
  nameKey: 'test.name',
  waterMlPerPersonPerDay: 3000,
  targetDays: 7,
  essentials: [
    item('firstAid', 'cat_medicine', 1, 0, 'firstAidKit'),
    item('painkiller', 'cat_medicine', 1, 0, null),
    item('batteries', 'cat_light_power', 4, 0, 'batteries'),
    item('torch', 'cat_light_power', 1, 0, 'headlamp'),
    item('radio', 'cat_light_power', 1, 0, 'radio'),
    item('whistle', 'cat_tools_other', 1, 0, null),
    item('stoveGas', 'cat_fuel_cooking', 1, 0, 'stove'),
    item('matches', 'cat_fuel_cooking', 1, 0, null),
  ],
  kit: [],
  kitNameKey: 'custom.kitName',
  source: null,
  disclaimerKey: null,
};
