// SPDX-License-Identifier: GPL-3.0-only
// Changing the type of a pet card (docs/architecture.md 4.2): when the card's amounts still equal the
// old type's defaults they are replaced by the new type's defaults; amounts the user edited stay.
import { PET_DEFAULTS, type Pet, type PetType } from '../../../domain/types';

export function patchForPetType(
  pet: Pick<Pet, 'type' | 'waterMlPerDay' | 'foodGPerDay'>,
  type: PetType,
): Pick<Pet, 'type'> & Partial<Pick<Pet, 'waterMlPerDay' | 'foodGPerDay'>> {
  const old = PET_DEFAULTS[pet.type];
  const untouched = pet.waterMlPerDay === old.waterMlPerDay && pet.foodGPerDay === old.foodGPerDay;
  return untouched ? { type, ...PET_DEFAULTS[type] } : { type };
}
