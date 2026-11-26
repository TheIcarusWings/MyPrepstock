// SPDX-License-Identifier: GPL-3.0-only
// Settings > Reminders (artboards Reminders and Reminders-Denied; docs/architecture.md 10.3.5,
// R4–R6). Every control writes its settings field (§4.3) and asks for a reconcile, so what is
// scheduled follows at once. The master switch runs the permission flow: on → the system prompt
// (enableReminders), off → everything pending cancelled (disableReminders).
//   - Permission denied (R5): a banner with "Open Settings"; the threshold and kit review rows stay
//     visible but inactive, and the stored choices are kept. Returning from the system settings
//     reads the permission again (resume).
//   - PWA (R6): no master switch, the note about in-app reminders; the rows drive the in-app list.
import { useIonRouter } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Settings } from '../../../domain/types';
import { formatDate, formatTime } from '../../../i18n/format';
import { resolveOverlayPath, ROUTES } from '../../../routes';
import { useSettings } from '../../hooks/useInventory';
import { useLastCompletedKitReview } from '../../hooks/useKitReview';
import { useRepositories } from '../../hooks/useOperations';
import { useReconcile } from '../../hooks/useReconcile';
import { useNotificationPermission } from '../../hooks/useReminders';
import { useServices } from '../../hooks/useServices';
import { getAppMode } from '../../theme/mode';
import { ChoiceSheet } from '../onboarding/ChoiceSheet';
import { DeniedBanner, InactiveSwitch } from '../reminders/Denied';
import { Foot, Group, Row, Section, SettingsFrame, Switch } from './parts';
import { nextKitReviewDate } from './summary';

type Thresholds = Settings['alertThresholds'];
type Picker = { kind: 'threshold'; index: 0 | 1 | 2 } | { kind: 'kit' } | { kind: 'water' } | null;

const DAY_CHOICES = [365, 270, 180, 120, 90, 60, 45, 30, 21, 14, 10, 7, 5, 3, 2, 1];
const MONTH_CHOICES = [1, 2, 3, 4, 6, 9, 12, 18, 24];

/** §4.3: thresholds are strictly descending, each 1 to 365: what a row may take given its neighbours. */
export function thresholdChoices(thresholds: Thresholds, index: 0 | 1 | 2): number[] {
  const above = index === 0 ? Infinity : (thresholds[index - 1]?.days ?? Infinity);
  const below = index === 2 ? 0 : (thresholds[index + 1]?.days ?? 0);
  const current = thresholds[index].days;
  const all = new Set([...DAY_CHOICES, current]);
  return [...all].filter((d) => d < above && d > below).sort((a, b) => b - a);
}

/** The month choices, with the stored value even when it is not one of the usual ones. */
function monthChoices(current: number): number[] {
  return [...new Set([...MONTH_CHOICES, current])].sort((a, b) => a - b);
}

export function RemindersPage() {
  const { t } = useTranslation(['settings', 'common', 'reminders']);
  const settings = useSettings();
  const lastReview = useLastCompletedKitReview();
  const repos = useRepositories();
  const { platform, notifications } = useServices();
  const reconcile = useReconcile();
  const { permission, refresh } = useNotificationPermission();
  const router = useIonRouter();
  const [picker, setPicker] = useState<Picker>(null);
  const [busy, setBusy] = useState(false);

  if (!settings || lastReview === undefined) {
    return (
      <SettingsFrame testId="page-reminders" title={t('settings:reminders.title')} back>
        {null}
      </SettingsFrame>
    );
  }
  const system = platform.capabilities.systemNotifications;
  const denied = system && permission === 'denied';
  const update = (patch: Parameters<typeof repos.settings.update>[0]) =>
    void repos.settings
      .update(patch)
      .then(() => reconcile('settingsChange'))
      .catch(() => undefined);
  const setThreshold = (index: 0 | 1 | 2, patch: Partial<Thresholds[number]>) => {
    const next = settings.alertThresholds.map((x, i) =>
      i === index ? { ...x, ...patch } : x,
    ) as Thresholds;
    update({ alertThresholds: next });
  };
  const setAllowed = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (on) await notifications.enableReminders();
      else await notifications.disableReminders();
      await refresh();
    } catch {
      /* the switch shows the stored state */
    } finally {
      setBusy(false);
    }
  };
  const names = [
    { title: t('settings:reminders.first'), detail: t('settings:reminders.firstDetail') },
    { title: t('settings:reminders.second'), detail: t('settings:reminders.secondDetail') },
    { title: t('settings:reminders.last'), detail: t('settings:reminders.lastDetail') },
  ] as const;
  // §4.11: the anchor is the last completed review (else onboarding); a review in progress does not
  // move it. The row opens the Kit review, which resumes that review or starts one.
  const reviewDate = nextKitReviewDate(
    { ...settings, kitReviewEnabled: true },
    lastReview?.completedOn ?? null,
  );
  const monthsText = (count: number) => t('settings:reminders.months', { count });
  const inactive = (name: string) => t('reminders:denied.inactiveA11y', { name });

  const waterSection = (
    <Section title={t('settings:reminders.waterSection')}>
      <Group>
        <Row
          title={t('settings:reminders.selfFilled')}
          detail={t('settings:reminders.selfFilledDetail')}
          value={t('settings:reminders.everyMonths', { count: settings.waterRotationMonths })}
          valueRight
          testId="row-water-rotation"
          onClick={() => setPicker({ kind: 'water' })}
        />
        <Row
          title={t('settings:reminders.sealed')}
          detail={t('settings:reminders.sealedDetail')}
          value={t('settings:reminders.labelDate')}
          valueRight
          testId="row-sealed"
        />
      </Group>
      <Foot>{t('settings:reminders.localNote')}</Foot>
    </Section>
  );

  return (
    <SettingsFrame testId="page-reminders" title={t('settings:reminders.title')} back>
      <div className="mp-set-listgap" />
      {denied ? (
        <DeniedBanner
          android={getAppMode() === 'md'}
          onOpenSettings={() => void platform.openAppSettings()}
        />
      ) : system ? (
        <Group>
          <Row
            title={t('settings:reminders.allow')}
            detail={t('settings:reminders.allowDetail')}
            testId="row-allow"
            trailing={
              <Switch
                checked={settings.remindersEnabled && permission === 'granted'}
                label={t('settings:reminders.allow')}
                testId="switch-allow"
                disabled={busy || permission === undefined}
                onChange={(on) => void setAllowed(on)}
              />
            }
          />
        </Group>
      ) : (
        <Foot testId="browser-note">{t('settings:reminders.browserNote')}</Foot>
      )}

      <Section title={t('settings:reminders.beforeExpiry')}>
        <Group testId="thresholds">
          {settings.alertThresholds.map((threshold, i) => {
            const index = i as 0 | 1 | 2;
            const name = names[index];
            if (denied) {
              return (
                <div
                  key={index}
                  className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon"
                  data-testid={`row-threshold-${index + 1}`}
                >
                  <span className="mp-onb-g mp-rem-na">
                    <span className="mp-onb-t">{name.title}</span>
                    <span className="mp-onb-d">{name.detail}</span>
                  </span>
                  <span className="mp-set-pv mp-rem-na" data-testid={`pill-threshold-${index + 1}`}>
                    <span>{t('settings:reminders.daysValue', { count: threshold.days })}</span>
                  </span>
                  <InactiveSwitch
                    checked={threshold.enabled}
                    label={inactive(name.title)}
                    testId={`switch-threshold-${index + 1}`}
                  />
                </div>
              );
            }
            return (
              <Row
                key={index}
                title={name.title}
                detail={name.detail}
                testId={`row-threshold-${index + 1}`}
                trailing={
                  <>
                    <button
                      type="button"
                      className="mp-set-pv"
                      aria-label={t('settings:reminders.pillA11y', {
                        name: name.title,
                        count: threshold.days,
                      })}
                      data-testid={`pill-threshold-${index + 1}`}
                      onClick={() => setPicker({ kind: 'threshold', index })}
                    >
                      <span>{t('settings:reminders.daysValue', { count: threshold.days })}</span>
                    </button>
                    <Switch
                      checked={threshold.enabled}
                      label={name.title}
                      testId={`switch-threshold-${index + 1}`}
                      onChange={(enabled) => setThreshold(index, { enabled })}
                    />
                  </>
                }
              />
            );
          })}
        </Group>
        {!denied && <Foot>{t('settings:reminders.groupNote')}</Foot>}
      </Section>

      {denied ? (
        <>
          <Section title={t('settings:reminders.kitSection')}>
            <Group>
              <div
                className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon"
                data-testid="row-kit-review"
              >
                <span className="mp-onb-g mp-rem-na">
                  <span className="mp-onb-t">{t('settings:reminders.kitReviewTitle')}</span>
                  <span className="mp-onb-d mp-onb-num">
                    {reviewDate
                      ? t('reminders:denied.kitDetail', {
                          count: settings.kitReviewIntervalMonths,
                          date: formatDate(reviewDate),
                        })
                      : t('reminders:denied.kitDetailNoDate', {
                          count: settings.kitReviewIntervalMonths,
                        })}
                  </span>
                </span>
                <InactiveSwitch
                  checked={settings.kitReviewEnabled}
                  label={inactive(t('settings:reminders.kitReviewA11y'))}
                  testId="switch-kit-review"
                />
              </div>
            </Group>
            <Foot testId="denied-foot">{t('reminders:denied.foot')}</Foot>
          </Section>
          {waterSection}
        </>
      ) : (
        <>
          <Section title={t('settings:reminders.timeSection')}>
            <Group>
              <div className="mp-onb-row mp-onb-row--static mp-set-row">
                <span className="mp-onb-t mp-onb-grow">{t('settings:reminders.notifyAt')}</span>
                <label className="mp-set-pv">
                  <span data-testid="notify-time">{formatTime(settings.notificationTime)}</span>
                  <input
                    type="time"
                    step={300}
                    value={settings.notificationTime}
                    aria-label={t('settings:reminders.notifyAt')}
                    data-testid="input-notify-time"
                    onChange={(e) => {
                      // §4.3: HH:mm in steps of five minutes.
                      const match = /^(\d{2}):(\d{2})$/.exec(e.target.value);
                      if (!match) return;
                      const minutes = Math.min(55, Math.round(Number(match[2]) / 5) * 5);
                      update({
                        notificationTime: `${match[1]}:${String(minutes).padStart(2, '0')}`,
                      });
                    }}
                  />
                </label>
              </div>
            </Group>
          </Section>

          <Section title={t('settings:reminders.kitSection')}>
            <Group>
              <Row
                title={t('settings:reminders.kitReviewTitle')}
                detail={t('settings:reminders.kitReviewDetail')}
                testId="row-kit-review"
                trailing={
                  <Switch
                    checked={settings.kitReviewEnabled}
                    label={t('settings:reminders.kitReviewA11y')}
                    testId="switch-kit-review"
                    onChange={(kitReviewEnabled) => update({ kitReviewEnabled })}
                  />
                }
              />
              <Row
                title={t('settings:reminders.every')}
                value={monthsText(settings.kitReviewIntervalMonths)}
                valueRight
                testId="row-kit-every"
                onClick={() => setPicker({ kind: 'kit' })}
              />
              <Row
                title={t('settings:reminders.nextReview')}
                detail={
                  lastReview?.completedOn
                    ? t('settings:reminders.lastDone', { date: formatDate(lastReview.completedOn) })
                    : t('settings:reminders.neverDone')
                }
                value={reviewDate ? formatDate(reviewDate) : undefined}
                valueRight
                testId="row-kit-next"
                onClick={() => router.push(resolveOverlayPath(ROUTES.kitReview), 'forward')}
              />
            </Group>
          </Section>
          {waterSection}
        </>
      )}

      {picker?.kind === 'threshold' && (
        <ChoiceSheet
          title={t('settings:reminders.pickerTitle')}
          cancelLabel={t('common:actions.cancel')}
          choices={thresholdChoices(settings.alertThresholds, picker.index).map((days) => ({
            value: String(days),
            label: t('settings:reminders.daysValue', { count: days }),
          }))}
          selected={String(settings.alertThresholds[picker.index].days)}
          onClose={() => setPicker(null)}
          onChoose={(value) => {
            setThreshold(picker.index, { days: Number(value) });
            setPicker(null);
          }}
        />
      )}
      {picker?.kind === 'kit' && (
        <ChoiceSheet
          title={t('settings:reminders.monthsPicker')}
          cancelLabel={t('common:actions.cancel')}
          choices={monthChoices(settings.kitReviewIntervalMonths).map((m) => ({
            value: String(m),
            label: monthsText(m),
          }))}
          selected={String(settings.kitReviewIntervalMonths)}
          onClose={() => setPicker(null)}
          onChoose={(value) => {
            update({ kitReviewIntervalMonths: Number(value) });
            setPicker(null);
          }}
        />
      )}
      {picker?.kind === 'water' && (
        <ChoiceSheet
          title={t('settings:reminders.monthsPicker')}
          cancelLabel={t('common:actions.cancel')}
          choices={monthChoices(settings.waterRotationMonths).map((m) => ({
            value: String(m),
            label: monthsText(m),
          }))}
          selected={String(settings.waterRotationMonths)}
          onClose={() => setPicker(null)}
          onChoose={(value) => {
            update({ waterRotationMonths: Number(value) });
            setPicker(null);
          }}
        />
      )}
    </SettingsFrame>
  );
}
