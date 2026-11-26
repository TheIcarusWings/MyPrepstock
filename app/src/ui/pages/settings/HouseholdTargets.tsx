// SPDX-License-Identifier: GPL-3.0-only
// The Household and Targets sub-pages (docs/architecture.md 11.5): they reuse the onboarding editors
// (`HouseholdFields`, `TargetFields`), which write straight to the household, pets and settings rows.
// Targets adds the daily needs of one person (§4.3: water 500 ml steps, food in kcal).
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { clamp, dailyWaterText, kcalText } from '../onboarding/amounts';
import { CommitField, NumberStepper, useSerial } from '../onboarding/controls';
import { HouseholdFields } from '../onboarding/HouseholdFields';
import { TargetFields } from '../onboarding/TargetFields';
import { Foot, Group, Section, SettingsFrame } from './parts';

/** §4.3: a multiple of 500 ml, 500 to 20,000. */
const WATER_STEP_ML = 500;
const WATER_MIN_ML = 500;
const WATER_MAX_ML = 20000;
const ADULT_KCAL = { min: 500, max: 6000 } as const;
const CHILD_KCAL = { min: 300, max: 6000 } as const;

export function HouseholdSettingsPage() {
  const { t } = useTranslation(['settings', 'onboarding']);
  return (
    <SettingsFrame testId="page-settings-household" title={t('settings:household.title')} back>
      <HouseholdFields />
    </SettingsFrame>
  );
}

/** Typed food amounts: digits, with or without a thousands separator or the unit. */
export function parseKcal(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/\s*(kcal|ккал|キロカロリー|千卡|大卡)$/iu, '')
    .replace(/[\s.,]/g, '');
  return /^\d{1,5}$/.test(cleaned) ? Number(cleaned) : null;
}

function DailyNeeds() {
  const { t } = useTranslation(['settings', 'onboarding']);
  const settings = useSettings();
  const repos = useRepositories();
  const serial = useSerial();
  if (!settings) return null;
  const system = settings.unitSystem;
  // Read the stored value, not the rendered one: two quick taps count as two steps.
  const stepWater = (delta: number) =>
    serial(async () => {
      const current = await repos.settings.get();
      const ml = clamp(current.waterMlPerPersonPerDay + delta, WATER_MIN_ML, WATER_MAX_ML);
      await repos.settings.update({ waterMlPerPersonPerDay: ml });
    });
  const commitKcal =
    (field: 'kcalPerAdultPerDay' | 'kcalPerChildPerDay', range: { min: number; max: number }) =>
    (text: string) => {
      const value = parseKcal(text);
      if (value !== null)
        void repos.settings.update({ [field]: clamp(value, range.min, range.max) });
    };
  return (
    <Section title={t('settings:needs.title')}>
      <Group testId="daily-needs">
        <div className="mp-onb-row mp-onb-row--static mp-onb-row--stepper">
          <span className="mp-onb-t mp-onb-grow">{t('onboarding:preferences.water')}</span>
          <NumberStepper
            label={t('onboarding:preferences.waterA11y')}
            display={dailyWaterText(settings.waterMlPerPersonPerDay, system)}
            lessLabel={t('onboarding:preferences.waterLess')}
            moreLabel={t('onboarding:preferences.waterMore')}
            lessDisabled={settings.waterMlPerPersonPerDay <= WATER_MIN_ML}
            moreDisabled={settings.waterMlPerPersonPerDay >= WATER_MAX_ML}
            onLess={() => stepWater(-WATER_STEP_ML)}
            onMore={() => stepWater(WATER_STEP_ML)}
            wide
            testId="stepper-water"
          />
        </div>
        <CommitField
          label={t('settings:needs.kcalAdult')}
          inputMode="numeric"
          display={kcalText(settings.kcalPerAdultPerDay)}
          testId="kcal-adult"
          onCommit={commitKcal('kcalPerAdultPerDay', ADULT_KCAL)}
        />
        <CommitField
          label={t('settings:needs.kcalChild')}
          inputMode="numeric"
          display={kcalText(settings.kcalPerChildPerDay)}
          testId="kcal-child"
          onCommit={commitKcal('kcalPerChildPerDay', CHILD_KCAL)}
        />
      </Group>
      <Foot>{t('settings:needs.foot')}</Foot>
    </Section>
  );
}

export function TargetsSettingsPage() {
  const { t } = useTranslation(['settings', 'onboarding']);
  return (
    <SettingsFrame testId="page-settings-targets" title={t('settings:targets.title')} back>
      <TargetFields />
      <DailyNeeds />
    </SettingsFrame>
  );
}
