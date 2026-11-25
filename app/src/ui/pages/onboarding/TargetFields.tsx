// SPDX-License-Identifier: GPL-3.0-only
// "Days to cover": the 3 / 7 / 14 / Custom control, the Portugal note, and the live target card
// (artboard Onboarding-Household; docs/architecture.md 4.3, 8.1, 19 T7). Reused by the Settings
// targets editor (§11.5).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreset } from '../../../presets';
import { sentenceSpace } from '../../../i18n/format';
import { useSettings } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { useReadiness } from '../../hooks/useReadiness';
import { useServices } from '../../hooks/useServices';
import { clamp, kcalText, volumeText } from './amounts';
import { CommitField, Segmented } from './controls';

/** §4.3: "Onboarding offers 3 / 7 / 14 / Custom". */
export const TARGET_CHOICES = [3, 7, 14] as const;
type Choice = (typeof TARGET_CHOICES)[number] | 'custom';
const MAX_DAYS = 365;

export function TargetFields() {
  const { t } = useTranslation('onboarding');
  const settings = useSettings();
  const readiness = useReadiness();
  const repos = useRepositories();
  const { platform } = useServices();
  const [customOpen, setCustomOpen] = useState(false);
  if (!settings) return null;

  const days = settings.targetDays;
  const isCustom = customOpen || !(TARGET_CHOICES as readonly number[]).includes(days);
  const selected: Choice = isCustom ? 'custom' : (days as Choice);
  const options = [
    ...TARGET_CHOICES.map((value) => ({ value, label: t('target.days', { count: value }) })),
    { value: 'custom' as const, label: t('target.custom') },
  ];
  const preset = getPreset(settings.countryPresetId);
  // The note is the ANEPC wording, so it is shown only when the Portugal preset is selected.
  const anepc = preset.id === 'pt' ? preset.source : null;
  const system = settings.unitSystem;

  return (
    <>
      <h2 className="mp-onb-sec">{t('target.title')}</h2>
      <Segmented<Choice>
        className="mp-onb-seg--inset"
        options={options}
        selected={selected}
        label={t('target.a11y')}
        testId="target-chips"
        onSelect={(choice) => {
          if (choice === 'custom') {
            setCustomOpen(true);
            return;
          }
          setCustomOpen(false);
          void repos.settings.update({ targetDays: choice });
        }}
      />
      {isCustom && (
        <div className="mp-onb-grp mp-onb-grp--gap">
          <CommitField
            label={t('target.customLabel')}
            inputMode="numeric"
            display={String(days)}
            testId="target-custom"
            onCommit={(text) => {
              const value = /^\d{1,4}$/.test(text.trim()) ? Number(text.trim()) : null;
              if (value !== null) void repos.settings.update({ targetDays: clamp(value, 1, MAX_DAYS) });
            }}
          />
        </div>
      )}
      {anepc && (
        <p className="mp-onb-foot" data-testid="anepc-note">
          {t('target.anepc')}{sentenceSpace()}
          <a
            href={anepc.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              void platform.openExternal(anepc.url);
            }}
          >
            {t('target.viewSource')}
          </a>
        </p>
      )}
      <p className="mp-onb-foot">{t('target.foot')}</p>

      <div className="mp-onb-grp mp-onb-grp--card" data-testid="target-card">
        <span className="mp-onb-card__title">{t('target.card', { count: days })}</span>
        <div className="mp-onb-card__cols" aria-live="polite">
          {readiness && (
            <>
              <div className="mp-onb-card__col">
                <span className="mp-onb-card__num mp-onb-num" data-testid="target-water">
                  {volumeText(readiness.water.target, system)}
                </span>
                <span className="mp-onb-d">
                  {t('target.water', { perDay: volumeText(readiness.water.perDay, system) })}
                </span>
              </div>
              <div className="mp-onb-card__col">
                <span className="mp-onb-card__num mp-onb-num" data-testid="target-food">
                  {kcalText(readiness.food.target)}
                </span>
                <span className="mp-onb-d">
                  {t('target.food', { perDay: kcalText(readiness.food.perDay) })}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
