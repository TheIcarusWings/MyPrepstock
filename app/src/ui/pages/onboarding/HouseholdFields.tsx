// SPDX-License-Identifier: GPL-3.0-only
// People and pets (artboard Onboarding-Household). Every change is written straight to the household,
// pets and settings rows, so the target card, and every other screen, follows through the live
// queries (docs/architecture.md 11.1). Reused by the Settings household editor (§11.5).
import { useTranslation } from 'react-i18next';
import type { Pet, PetType, UnitSystem } from '../../../domain/types';
import { useHousehold, usePets, useSettings } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { clamp, dailyWaterParts, dailyWaterText, kcalText, massText, parseDailyWater, parseMass } from './amounts';
import { massParts } from '../../../domain/units';
import { CommitField, NumberStepper, Segmented, useSerial } from './controls';
import { PlusGlyph } from './icons';
import { patchForPetType } from './petDefaults';

/** §4.1 */
export const MAX_PEOPLE = 20;
const MAX_PET_WATER_ML = 20000;
const MAX_PET_FOOD_G = 10000;
const PET_TYPES: readonly PetType[] = ['dog', 'cat', 'other'];

export function HouseholdFields() {
  const { t } = useTranslation('onboarding');
  const household = useHousehold();
  const pets = usePets();
  const settings = useSettings();
  const repos = useRepositories();
  const serial = useSerial();
  if (!household || !pets || !settings) return null;

  const { adults, children } = household;
  const system = settings.unitSystem;
  const water = dailyWaterText(settings.waterMlPerPersonPerDay, system);
  // Read the stored row, not the rendered one: two quick taps count as two steps (§4.1 ranges).
  const bump = (field: 'adults' | 'children', delta: number) =>
    serial(async () => {
      const current = await repos.household.get();
      const next = clamp(current[field] + delta, 0, MAX_PEOPLE);
      const other = field === 'adults' ? current.children : current.adults;
      if (next + other >= 1) await repos.household.update({ [field]: next });
    });

  return (
    <>
      <h2 className="mp-onb-sec">{t('people.title')}</h2>
      <div className="mp-onb-grp">
        <div className="mp-onb-row mp-onb-row--static">
          <div className="mp-onb-g">
            <span className="mp-onb-t">{t('people.adults.label')}</span>
            <span className="mp-onb-d">
              {t('people.adults.detail', { water, kcal: kcalText(settings.kcalPerAdultPerDay) })}
            </span>
          </div>
          <NumberStepper
            label={t('people.adults.label')}
            display={String(adults)}
            lessLabel={t('people.adults.less')}
            moreLabel={t('people.adults.more')}
            lessDisabled={adults + children <= 1 || adults <= 0}
            moreDisabled={adults >= MAX_PEOPLE}
            onLess={() => bump('adults', -1)}
            onMore={() => bump('adults', 1)}
            testId="stepper-adults"
          />
        </div>
        <div className="mp-onb-row mp-onb-row--static">
          <div className="mp-onb-g">
            <span className="mp-onb-t">{t('people.children.label')}</span>
            <span className="mp-onb-d">
              {t('people.children.detail', {
                water,
                kcal: kcalText(settings.kcalPerChildPerDay),
              })}
            </span>
          </div>
          <NumberStepper
            label={t('people.children.label')}
            display={String(children)}
            lessLabel={t('people.children.less')}
            moreLabel={t('people.children.more')}
            lessDisabled={children <= 0}
            moreDisabled={children >= MAX_PEOPLE}
            onLess={() => bump('children', -1)}
            onMore={() => bump('children', 1)}
            testId="stepper-children"
          />
        </div>
      </div>

      <h2 className="mp-onb-sec">
        <span>{t('pets.title')}</span>
        <span className="mp-onb-sec__aside">{t('pets.count', { count: pets.length })}</span>
      </h2>
      {pets.map((pet, index) => (
        <PetCard key={pet.id} pet={pet} n={index + 1} system={system} />
      ))}
      <div className="mp-onb-grp mp-onb-grp--gap">
        <button
          type="button"
          className="mp-onb-row mp-onb-row--accent"
          data-testid="add-pet"
          onClick={() => void repos.pets.add('dog')}
        >
          <PlusGlyph />
          <span className="mp-onb-t">{pets.length === 0 ? t('pets.add') : t('pets.addAnother')}</span>
        </button>
      </div>
      {pets.length > 0 && <p className="mp-onb-foot">{t(petFootKey(pets))}</p>}
    </>
  );
}

function petFootKey(pets: readonly Pet[]) {
  const types = new Set(pets.map((p) => p.type));
  if (types.size > 1) return 'pets.footMixed' as const;
  const [only] = types;
  return only === 'dog' ? ('pets.footDog' as const) : only === 'cat' ? ('pets.footCat' as const) : ('pets.footOther' as const);
}

function PetCard({ pet, n, system }: { pet: Pet; n: number; system: UnitSystem }) {
  const { t } = useTranslation('onboarding');
  const repos = useRepositories();
  const labelId = `pet-type-${pet.id}`;
  const waterShown = dailyWaterParts(pet.waterMlPerDay, system).unit;
  const foodShown = massParts(pet.foodGPerDay, system).unit;
  const types = PET_TYPES.map((value) => ({ value, label: t(`pets.${value}`) }));

  return (
    <div className="mp-onb-grp mp-onb-grp--gap" data-testid={`pet-${n}`}>
      <div className="mp-onb-petype">
        <span className="mp-onb-d" id={labelId}>
          {t('pets.type', { n })}
        </span>
        <Segmented
          options={types}
          selected={pet.type}
          labelledBy={labelId}
          onSelect={(type) => {
            if (type !== pet.type) void repos.pets.update(pet.id, patchForPetType(pet, type));
          }}
        />
      </div>
      <CommitField
        label={t('pets.water')}
        inputMode="decimal"
        display={dailyWaterText(pet.waterMlPerDay, system)}
        testId={`pet-${n}-water`}
        onCommit={(text) => {
          const ml = parseDailyWater(text, waterShown, system);
          if (ml !== null) {
            void repos.pets.update(pet.id, { waterMlPerDay: clamp(ml, 0, MAX_PET_WATER_ML) });
          }
        }}
      />
      <CommitField
        label={t('pets.food')}
        inputMode="decimal"
        display={massText(pet.foodGPerDay, system)}
        testId={`pet-${n}-food`}
        onCommit={(text) => {
          const g = parseMass(text, foodShown, system);
          if (g !== null) void repos.pets.update(pet.id, { foodGPerDay: clamp(g, 0, MAX_PET_FOOD_G) });
        }}
      />
      <button
        type="button"
        className="mp-onb-row mp-onb-row--danger"
        aria-label={t('pets.removeA11y', { n })}
        data-testid={`pet-${n}-remove`}
        onClick={() => void repos.pets.remove(pet.id)}
      >
        <span className="mp-onb-t">{t('pets.remove')}</span>
      </button>
    </div>
  );
}
