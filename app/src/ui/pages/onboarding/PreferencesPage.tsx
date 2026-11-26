// SPDX-License-Identifier: GPL-3.0-only
// Onboarding step 2 of 2: country defaults, language and units, Finish (artboard
// Onboarding-Preferences; docs/architecture.md 4.3, 19 T7). There is no notification prompt here:
// reminders are offered when the first dated item is saved (artboard Notif-Prepermission).
import { useIonRouter } from '@ionic/react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language, UnitSystem } from '../../../domain/types';
import { setLanguage } from '../../../i18n';
import { sentenceSpace } from '../../../i18n/format';
import { getPreset, listPresets } from '../../../presets';
import { ROUTES } from '../../../routes';
import { useSettings } from '../../hooks/useInventory';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { clamp, dailyWaterText } from './amounts';
import { ChoiceSheet } from './ChoiceSheet';
import { languageName, languageSheetChoices } from './languages';
import { NumberStepper, Segmented, useSerial } from './controls';
import { ChevronGlyph } from './icons';
import { OnboardingPage, PrimaryButton } from './OnboardingPage';

/** §4.3: a multiple of 500 ml, 500 to 20,000. */
const WATER_STEP_ML = 500;
const WATER_MIN_ML = 500;
const WATER_MAX_ML = 20000;

type Sheet = 'country' | 'language' | null;

export function PreferencesPage({ onFinished }: { onFinished: () => void }) {
  const { t } = useTranslation(['onboarding', 'presets', 'common', 'locations']);
  const settings = useSettings();
  const repos = useRepositories();
  const ops = useOperations();
  const { platform } = useServices();
  const [goBag, setGoBag] = useState(false);
  const router = useIonRouter();
  const [sheet, setSheet] = useState<Sheet>(null);
  const finishing = useRef(false);
  const serial = useSerial();

  const preset = settings ? getPreset(settings.countryPresetId) : null;
  const source = preset?.source ?? null;
  const system = settings?.unitSystem ?? 'metric';

  const finish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      // Go-bag G 5 / G 8.7: one transaction sets onboardingCompletedAt and, when asked, the Go-bag.
      await ops.completeOnboarding({ keepsGoBag: goBag, goBagName: t('locations:goBag') });
      onFinished();
      router.push(ROUTES.home, 'root', 'replace');
    } finally {
      finishing.current = false;
    }
  };

  const nameOf = (nameKey: string) => t(`presets:${nameKey}` as 'presets:pt.name');
  // Read the stored value, not the rendered one: two quick taps count as two steps.
  const stepWater = (delta: number) =>
    serial(async () => {
      const current = await repos.settings.get();
      const ml = clamp(current.waterMlPerPersonPerDay + delta, WATER_MIN_ML, WATER_MAX_ML);
      await repos.settings.update({ waterMlPerPersonPerDay: ml });
    });

  return (
    <OnboardingPage
      testId="page-preferences"
      step={2}
      backTo={ROUTES.onboardingHousehold}
      title={t('onboarding:preferences.title')}
      intro={t('onboarding:preferences.intro')}
      action={
        <PrimaryButton testId="finish" onClick={() => void finish()}>
          {t('onboarding:preferences.finish')}
        </PrimaryButton>
      }
    >
      {settings && preset && (
        <>
          <h2 className="mp-onb-sec">{t('onboarding:preferences.countrySection')}</h2>
          <div className="mp-onb-grp">
            <button
              type="button"
              className="mp-onb-row"
              data-testid="row-country"
              onClick={() => setSheet('country')}
            >
              <span className="mp-onb-t mp-onb-grow">{t('onboarding:preferences.country')}</span>
              <span className="mp-onb-v" data-testid="country-value">
                {nameOf(preset.nameKey)}
              </span>
              <span className="mp-onb-ch">
                <ChevronGlyph />
              </span>
            </button>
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
            <div className="mp-onb-row mp-onb-row--static" data-testid="row-essentials">
              <span className="mp-onb-t mp-onb-grow">{t('onboarding:preferences.essentials')}</span>
              <span className="mp-onb-v mp-onb-num">
                {t('onboarding:preferences.essentialsCount', { count: preset.essentials.length })}
              </span>
            </div>
          </div>
          {source && preset.disclaimerKey && (
            <p className="mp-onb-foot" data-testid="preset-source">
              {t(`presets:${preset.disclaimerKey.replace(/\.disclaimer$/, '.basedOn')}` as 'presets:pt.basedOn')}{sentenceSpace()}
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.preventDefault();
                  void platform.openExternal(source.url);
                }}
              >
                {t('onboarding:target.viewSource')}
              </a>
              . {t(`presets:${preset.disclaimerKey}` as 'presets:pt.disclaimer')}
            </p>
          )}

          <div className="mp-onb-grp mp-onb-grp--gobag">
            <div className="mp-onb-row mp-onb-row--static mp-onb-row--gobag" data-testid="row-gobag">
              <span className="mp-onb-g">
                <span className="mp-onb-t" id="mp-onb-gobag">{t('onboarding:prefs.goBag.label')}</span>
                <span className="mp-onb-d">{t('onboarding:prefs.goBag.sub')}</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={goBag}
                aria-labelledby="mp-onb-gobag"
                data-testid="switch-gobag"
                className={goBag ? 'mp-onb-sw on' : 'mp-onb-sw'}
                onClick={() => setGoBag((on) => !on)}
              >
                <span />
              </button>
            </div>
          </div>

          <h2 className="mp-onb-sec">{t('onboarding:preferences.languageSection')}</h2>
          <div className="mp-onb-grp">
            <button
              type="button"
              className="mp-onb-row"
              data-testid="row-language"
              onClick={() => setSheet('language')}
            >
              <span className="mp-onb-t mp-onb-grow">{t('onboarding:preferences.language')}</span>
              <span className="mp-onb-v">{languageName(settings.language)}</span>
              <span className="mp-onb-ch">
                <ChevronGlyph />
              </span>
            </button>
            <div className="mp-onb-row mp-onb-row--static mp-onb-row--seg">
              <span className="mp-onb-t mp-onb-grow">{t('onboarding:preferences.units')}</span>
              <Segmented<UnitSystem>
                className="mp-onb-seg--units"
                label={t('onboarding:preferences.units')}
                selected={settings.unitSystem}
                options={[
                  { value: 'metric', label: t('onboarding:preferences.metric') },
                  { value: 'imperial', label: t('onboarding:preferences.imperial') },
                ]}
                onSelect={(unitSystem) => void repos.settings.update({ unitSystem })}
                testId="units"
              />
            </div>
          </div>
          <p className="mp-onb-foot">{t('onboarding:preferences.remindersNote')}</p>

          {sheet === 'country' && (
            <ChoiceSheet
              title={t('onboarding:preferences.countrySheet')}
              cancelLabel={t('common:actions.cancel')}
              choices={listPresets().map((p) => ({ value: p.id, label: nameOf(p.nameKey) }))}
              selected={settings.countryPresetId}
              onClose={() => setSheet(null)}
              onChoose={(id) => {
                // §4.3: choosing a country copies its water amount and target days; both stay editable.
                const chosen = getPreset(id);
                void repos.settings.update({
                  countryPresetId: chosen.id,
                  waterMlPerPersonPerDay: chosen.waterMlPerPersonPerDay,
                  targetDays: chosen.targetDays,
                });
                setSheet(null);
              }}
            />
          )}
          {sheet === 'language' && (
            <ChoiceSheet
              title={t('onboarding:preferences.languageSheet')}
              cancelLabel={t('common:actions.cancel')}
              choices={languageSheetChoices(t('common:language.untranslated'))}
              selected={settings.language}
              onClose={() => setSheet(null)}
              onChoose={(value) => {
                const language = value as Language;
                // Applies at once: the screen re-renders in the new language while the row is saved.
                void setLanguage(language);
                void repos.settings.update({ language });
                setSheet(null);
              }}
            />
          )}
        </>
      )}
    </OnboardingPage>
  );
}
