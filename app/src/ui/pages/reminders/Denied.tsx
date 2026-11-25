// SPDX-License-Identifier: GPL-3.0-only
// The notifications-off state of Settings > Reminders (artboard 28 Reminders-Denied; R5): the banner
// with "Open Settings", and the switch that stays visible but does nothing, so the screen never
// shows switches that seem to work while no reminder can reach the user.
import { useTranslation } from 'react-i18next';
import './reminders.css';

const BellOff = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
    <path d="M8.5 5.5A6 6 0 0 1 18 11v4M19.5 18h-15L6 16v-5c0-.7.1-1.3.3-1.9M10 21h4M3 3l18 18" />
  </svg>
);

export function DeniedBanner({
  android,
  onOpenSettings,
}: {
  /** The body names the system whose settings hold the switch. */
  android: boolean;
  onOpenSettings: () => void;
}) {
  const { t } = useTranslation('reminders');
  return (
    <section className="mp-rem-banner" aria-label={t('denied.a11y')} data-testid="denied-banner">
      <div className="mp-rem-banner__head">
        <BellOff />
        <div>
          <h2 className="mp-rem-banner__title">{t('denied.title')}</h2>
          <p className="mp-rem-banner__body">
            {android ? t('denied.bodyAndroid') : t('denied.bodyIos')}
          </p>
        </div>
      </div>
      <button
        type="button"
        className="mp-rem-banner__open"
        onClick={onOpenSettings}
        data-testid="denied-open-settings"
      >
        {t('denied.openSettings')}
      </button>
    </section>
  );
}

/** A switch shown as not available: focusable and announced, but it changes nothing. */
export function InactiveSwitch({
  checked,
  label,
  testId,
}: {
  checked: boolean;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled="true"
      aria-label={label}
      data-testid={testId}
      className={`mp-set-sw mp-rem-sw-na${checked ? ' on' : ''}`}
    >
      <span />
    </button>
  );
}
