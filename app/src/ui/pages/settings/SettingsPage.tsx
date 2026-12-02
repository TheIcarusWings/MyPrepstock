// SPDX-License-Identifier: GPL-3.0-only
// The Settings tab (docs/architecture.md 19 T12; artboards Settings, Settings-Android): the grouped
// list, with Appearance, Language, Units, the country preset and the lookup switch applied at once.
// Every other row opens a sub-page. There is no sync row (placeholder features are a review risk).
import { useIonRouter } from '@ionic/react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_INFO, needsCommunityReview } from '../../../domain/languages';
import type { Appearance, Language, UnitSystem } from '../../../domain/types';
import { formatDate, formatNumber, sentenceSpace } from '../../../i18n/format';
import { setLanguage, withNamespaces } from '../../../i18n';
import { getPreset, listPresets } from '../../../presets';
import { ROUTES } from '../../../routes';
import {
  useCategories,
  useHousehold,
  useLocations,
  usePets,
  useSettings,
} from '../../hooks/useInventory';
import { useLastCompletedKitReview } from '../../hooks/useKitReview';
import { useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { setAppearance } from '../../theme/appearance';
import { getAppMode } from '../../theme/mode';
import { dailyWaterText, kcalText } from '../onboarding/amounts';
import { ChoiceSheet } from '../onboarding/ChoiceSheet';
import { languageName, languageSheetChoices } from '../onboarding/languages';
import { Segmented } from '../onboarding/controls';
import { DeleteAllData } from './DeleteAllData';
import { ISSUES_URL, SOURCE_URL } from './links';
import { SettingsIcon } from './icons';
import { Foot, Group, Row, Section, SettingsFrame, Switch, useOpenExternal } from './parts';
import { householdSummary, nextKitReviewDate, reminderSummary, type Translate } from './summary';
import { supportRow } from './support';
import { APP_HOST, SELF_HOSTED } from '../../../hosting';

type Sheet = 'country' | 'language' | 'units' | 'support' | null;

// The iOS tip jar is its own chunk with its own strings, loaded on the first tap (§18.1, T21).
const SupportSheet = lazy(() =>
  withNamespaces(['support'], () => import('../support')).then((m) => ({
    default: m.SupportSheet,
  })),
);
const APPEARANCES: readonly Appearance[] = ['system', 'light', 'dark'];

/**
 * The desktop web layout (docs/design/desktop-web.md §4.5 rule 2) shows the rows that are inline on
 * the phone's Settings root under two detail routes: `general` (Region and display, plus the
 * desktop-only `extra` rows) and `privacy` (Privacy, About and Delete all data). Unset: the root.
 */
export interface SettingsPageProps {
  only?: 'general' | 'privacy';
  /** The title of the `only` page. */
  title?: string;
  /** Rows appended to the `general` page (the keyboard shortcuts switch). */
  extra?: ReactNode;
}

export function SettingsPage({ only, title: onlyTitle, extra }: SettingsPageProps = {}) {
  const { t } = useTranslation(['settings', 'onboarding', 'presets', 'common']);
  const settings = useSettings();
  const household = useHousehold();
  const pets = usePets();
  const categories = useCategories();
  const locations = useLocations();
  const lastReview = useLastCompletedKitReview();
  const repos = useRepositories();
  const { platform, lookupQueue } = useServices();
  const router = useIonRouter();
  const open = useOpenExternal();
  const [sheet, setSheet] = useState<Sheet>(null);
  const md = getAppMode() === 'md';
  const go = (path: string) => () => router.push(path, 'forward');

  const show = (part: 'root' | 'general' | 'privacy') => only === undefined || only === part;
  const testId = only === undefined ? 'page-settings' : `page-settings-${only}`;
  const pageTitle = only === undefined ? t('settings:title') : (onlyTitle ?? t('settings:title'));

  const ready =
    settings && household && pets && categories && locations && lastReview !== undefined;
  if (!ready)
    return (
      <SettingsFrame testId={testId} title={pageTitle}>
        {null}
      </SettingsFrame>
    );

  const system = settings.unitSystem;
  const preset = getPreset(settings.countryPresetId);
  const source = preset.source;
  const nameOf = (nameKey: string) => t(`presets:${nameKey}` as 'presets:pt.name');
  const appearanceLabel: Record<Appearance, string> = {
    system: t('settings:appearance.system'),
    light: t('settings:appearance.light'),
    dark: t('settings:appearance.dark'),
  };
  const reviewDate = nextKitReviewDate(settings, lastReview?.completedOn ?? null);
  const support = supportRow(platform.capabilities);
  // The label reader's one-time download: Android and the web only (the iPhone reads with Apple
  // Vision); a self-hosted build names no MyPrepstock host (ADR-0012).
  const reading =
    platform.platform === 'ios' ? '' : SELF_HOSTED ? t('settings:privacy.readingSelfHosted') : t('settings:privacy.reading', { host: APP_HOST });
  const privacyText = t('settings:privacy.text', { reading }).trim();
  const battery =
    md && platform.capabilities.systemNotifications && platform.capabilities.openAppSettings;

  const chooseAppearance = (appearance: Appearance) => {
    // Applied at once, and remembered for the next first paint (§12.2).
    setAppearance(appearance);
    void repos.settings.update({ appearance });
  };

  return (
    <SettingsFrame testId={testId} title={pageTitle}>
      {show('root') && (
        <>
      <Section title={t('settings:sections.household')}>
        <Group>
          <Row
            icon="household"
            title={t('settings:household.row')}
            detail={householdSummary(t as unknown as Translate, household, pets)}
            testId="row-household"
            onClick={go(ROUTES.settingsHousehold)}
          />
          <Row
            icon="days"
            title={t('settings:days.row')}
            value={t('onboarding:target.days', { count: settings.targetDays })}
            testId="row-days"
            onClick={go(ROUTES.settingsTargets)}
          />
          <Row
            icon="needs"
            title={t('settings:needs.row')}
            detail={t('settings:needs.detail', {
              water: dailyWaterText(settings.waterMlPerPersonPerDay, system),
              adult: formatNumber(settings.kcalPerAdultPerDay),
              child: kcalText(settings.kcalPerChildPerDay),
            })}
            testId="row-needs"
            onClick={go(ROUTES.settingsTargets)}
          />
        </Group>
      </Section>

      <Section title={t('settings:sections.inventory')}>
        <Group>
          <Row
            icon="categories"
            title={t('settings:categories.row')}
            value={t('settings:categories.detail', { count: categories.length })}
            testId="row-categories"
            onClick={go(ROUTES.settingsCategories)}
          />
          <Row
            icon="locations"
            title={t(locations.some((l) => l.isBag) ? 'settings:locations.rowBags' : 'settings:locations.row')}
            value={t('settings:locations.detail', { count: locations.length })}
            testId="row-locations"
            onClick={go(ROUTES.settingsLocations)}
          />
        </Group>
      </Section>
        </>
      )}

      {show('general') && (
      <Section title={t('settings:sections.region')}>
        <Group>
          <Row
            icon="country"
            title={t('settings:country.row')}
            value={nameOf(preset.nameKey)}
            testId="row-country"
            onClick={() => setSheet('country')}
          />
          <Row
            icon="language"
            title={t('settings:language.row')}
            value={languageName(settings.language)}
            testId="row-language"
            onClick={() => setSheet('language')}
          />
          <Row
            icon="units"
            title={t('settings:units.row')}
            value={
              system === 'metric'
                ? t('onboarding:preferences.metric')
                : t('onboarding:preferences.imperial')
            }
            testId="row-units"
            onClick={() => setSheet('units')}
          />
          {md ? (
            <div
              className="mp-onb-row mp-onb-row--static mp-set-row mp-set-row--wrap"
              data-testid="row-appearance"
            >
              <span className="mp-set-ic">
                <SettingsIcon name="appearance" size={24} />
              </span>
              <span className="mp-onb-g">
                <span className="mp-onb-t">{t('settings:appearance.row')}</span>
                <span className="mp-onb-d">{t('settings:appearance.hint')}</span>
              </span>
              <div
                className="mp-set-chips"
                role="group"
                aria-label={t('settings:appearance.row')}
                data-testid="appearance"
              >
                {APPEARANCES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={value === settings.appearance ? 'on' : undefined}
                    aria-pressed={value === settings.appearance}
                    aria-label={
                      value === 'system' ? t('settings:appearance.systemA11y') : undefined
                    }
                    onClick={() => chooseAppearance(value)}
                  >
                    <span>
                      {value === settings.appearance && (
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                          <path d="m5 12.5 4.5 4.5L19 7.5" />
                        </svg>
                      )}
                      {appearanceLabel[value]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="mp-onb-row mp-onb-row--static mp-onb-row--seg mp-set-row"
              data-testid="row-appearance"
            >
              <span className="mp-set-ic">
                <SettingsIcon name="appearance" />
              </span>
              <span className="mp-onb-t mp-onb-grow">{t('settings:appearance.row')}</span>
              <Segmented<Appearance>
                className="mp-set-seg"
                label={t('settings:appearance.row')}
                selected={settings.appearance}
                options={APPEARANCES.map((value) => ({
                  value,
                  label: appearanceLabel[value],
                  ariaLabel: value === 'system' ? t('settings:appearance.systemA11y') : undefined,
                }))}
                onSelect={chooseAppearance}
                testId="appearance"
              />
            </div>
          )}
        </Group>
        {source && preset.disclaimerKey && (
          <Foot testId="preset-source">
            {t(
              `presets:${preset.disclaimerKey.replace(/\.disclaimer$/, '.basedOn')}` as 'presets:pt.basedOn',
            )}
            {sentenceSpace()}
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                open(source.url);
              }}
            >
              {t('settings:country.viewSource')}
            </a>
            . {t(`presets:${preset.disclaimerKey}` as 'presets:pt.disclaimer')}
          </Foot>
        )}
      </Section>
      )}
      {only === 'general' && extra}

      {show('root') && (
        <>
      <Section title={t('settings:sections.reminders')}>
        <Group>
          <Row
            icon="reminders"
            title={t('settings:reminders.row')}
            detail={reminderSummary(
              t as unknown as Translate,
              settings,
              reviewDate ? formatDate(reviewDate) : null,
            )}
            testId="row-reminders"
            onClick={go(ROUTES.settingsReminders)}
          />
          {battery && (
            <Row
              icon="battery"
              title={t('settings:reminders.batteryTitle')}
              detail={t('settings:reminders.batteryDetail')}
              testId="row-battery"
              onClick={() => void platform.openAppSettings()}
            />
          )}
        </Group>
      </Section>

      <Section title={t('settings:sections.data')}>
        <Group>
          <Row
            icon="export"
            title={t('settings:data.export')}
            detail={t('settings:data.exportDetail')}
            testId="row-export"
            onClick={go(ROUTES.settingsData)}
          />
          <Row
            icon="print"
            title={t('settings:data.print')}
            detail={t('settings:data.printDetail')}
            testId="row-print"
            onClick={go(ROUTES.settingsPrint)}
          />
        </Group>
      </Section>
        </>
      )}

      {show('privacy') && (
        <>
      <Section title={t('settings:sections.privacy')}>
        <Group>
          <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-row--top">
            <span className="mp-set-ic">
              <SettingsIcon name="lock" size={md ? 24 : 18} />
            </span>
            <p className="mp-set-privacy" data-testid="privacy-text">
              {privacyText}
            </p>
          </div>
          <Row
            title={t('settings:privacy.lookup')}
            detail={t('settings:privacy.lookupDetail')}
            testId="row-lookup"
            trailing={
              <Switch
                checked={settings.lookupEnabled}
                label={t('settings:privacy.lookup')}
                testId="switch-lookup"
                onChange={(lookupEnabled) => {
                  void repos.settings.update({ lookupEnabled });
                  // §10.2 rules 4 and 6: switching off clears what is waiting to be looked up.
                  if (!lookupEnabled) void lookupQueue.clear();
                }}
              />
            }
          />
        </Group>
      </Section>

      <Section title={t('settings:sections.about')}>
        <Group>
          {support?.kind === 'tip' && (
            <Row
              icon="support"
              title={t('settings:about.support')}
              detail={t('settings:about.supportTip')}
              testId="row-support"
              onClick={() => setSheet('support')}
            />
          )}
          {support?.kind === 'donate' && (
            <Row
              icon="support"
              title={t('settings:about.support')}
              detail={t('settings:about.supportDonate')}
              href={support.url}
              testId="row-support"
            />
          )}
          <Row
            title={t('settings:about.licence')}
            value={t('settings:about.licenceValue')}
            testId="row-licence"
            onClick={go(ROUTES.settingsAbout)}
          />
          <Row
            title={t('settings:about.source')}
            detail={md ? t('settings:about.sourceDetail') : undefined}
            href={SOURCE_URL}
            testId="row-source"
          />
          <Row
            title={t('settings:about.off')}
            detail={t('settings:about.offDetail')}
            href="https://world.openfoodfacts.org"
            testId="row-off"
          />
          <Row
            title={t('settings:about.version')}
            value={`${platform.appVersion} (${platform.buildNumber})`}
            testId="row-version"
          />
        </Group>
      </Section>

      <DeleteAllData />
      {!md && <Foot center>{t('settings:delete.foot')}</Foot>}
        </>
      )}

      {sheet === 'country' && (
        <ChoiceSheet
          title={t('settings:country.sheet')}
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
          title={t('settings:language.sheet')}
          cancelLabel={t('common:actions.cancel')}
          choices={languageSheetChoices(t('common:language.untranslated'))}
          selected={settings.language}
          footer={
            needsCommunityReview(settings.language) ? (
              <p className="mp-set-review" data-testid="language-review-note">
                {t('settings:language.reviewNote')}
                {LANGUAGE_INFO[settings.language].script === 'cjk' ? '' : ' '}
                <a
                  href={ISSUES_URL}
                  data-testid="language-review-link"
                  onClick={(e) => {
                    e.preventDefault();
                    open(ISSUES_URL);
                  }}
                >
                  {t('settings:language.reviewLink')}
                </a>
              </p>
            ) : null
          }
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
      {sheet === 'units' && (
        <ChoiceSheet
          title={t('settings:units.sheet')}
          cancelLabel={t('common:actions.cancel')}
          choices={[
            { value: 'metric', label: t('onboarding:preferences.metric') },
            { value: 'imperial', label: t('onboarding:preferences.imperial') },
          ]}
          selected={system}
          onClose={() => setSheet(null)}
          onChoose={(value) => {
            void repos.settings.update({ unitSystem: value as UnitSystem });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'support' && (
        <Suspense fallback={null}>
          <SupportSheet onClose={() => setSheet(null)} />
        </Suspense>
      )}
    </SettingsFrame>
  );
}
