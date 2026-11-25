// SPDX-License-Identifier: GPL-3.0-only
// The reminder ask (artboard 19 Notif-Prepermission; docs/architecture.md 10.3.5, R4): a sheet over
// Saved right after the first item with a date is saved. It previews the real notification for that
// item, lists what will be sent and promises nothing else. "Allow reminders" leads to the system
// prompt; "Not now" is equal and the choice stays in Settings. Never shown in onboarding or on the PWA.
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { Settings } from '../../../domain/types';
import { getFormatLocale } from '../../../i18n/format';
import type { NotificationPreview } from '../../../services/notifications/types';
import { getAppMode } from '../../theme/mode';
import './reminders.css';
import { useBackClose } from '../../hooks/useBackClose';

export interface PrePermissionSheetProps {
  preview: NotificationPreview | null;
  /** Self-filled water asks about a refill, everything else about expiry. */
  kind: 'expiry' | 'refill';
  settings: Pick<
    Settings,
    'alertThresholds' | 'kitReviewEnabled' | 'kitReviewIntervalMonths' | 'language'
  >;
  onAllow: () => void;
  onNotNow: () => void;
}

const Check = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/**
 * The app's own icon, as the system shows it on a notification (T20). It is the PWA icon file,
 * which the icon task (T23) generates from the app mark together with the native icons, so the
 * preview always matches the installed icon. Decorative: the preview has its own label.
 */
const APP_ICON = '/icons/icon-192.png';

export function PrePermissionSheet({
  preview,
  kind,
  settings,
  onAllow,
  onNotNow,
}: PrePermissionSheetProps) {
  const { t } = useTranslation('reminders');
  const titleId = useId();
  const box = useRef<HTMLElement>(null);
  const md = getAppMode() === 'md';
  // Android back is "Not now" (docs/architecture.md 10.3.5).
  useBackClose(true, onNotNow);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button')?.focus();
  }, []);

  const days = settings.alertThresholds.filter((x) => x.enabled).map((x) => String(x.days));
  const times = new Intl.ListFormat(getFormatLocale(settings.language), {
    style: 'long',
    type: 'conjunction',
  }).format(days);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onNotNow();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>('button') ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="mp-rem-wrap" onKeyDown={onKeyDown}>
      <div className="mp-rem-dim" aria-hidden="true" />
      <section
        ref={box}
        className="mp-rem-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="prepermission-sheet"
      >
        <span className="mp-rem-grab" aria-hidden="true" />
        <h2 id={titleId} className="mp-rem-sheet__title">
          {kind === 'refill' ? t('ask.titleRefill') : t('ask.title')}
        </h2>
        <p className="mp-rem-sheet__body">{t('ask.body')}</p>

        {preview && (
          <div
            className="mp-rem-preview"
            role="img"
            aria-label={t('ask.exampleA11y', { title: preview.title, body: preview.body })}
            data-testid="prepermission-preview"
          >
            <span className="mp-rem-preview__icon">
              <img src={APP_ICON} alt="" width={36} height={36} data-testid="prepermission-app-icon" />
            </span>
            <span className="mp-rem-preview__text">
              <span className="mp-rem-preview__meta">
                <span>{t('ask.app')}</span>
                <span>{t('ask.example')}</span>
              </span>
              <span className="mp-rem-preview__title">{preview.title}</span>
              <span className="mp-rem-preview__body">{preview.body}</span>
            </span>
          </div>
        )}

        <ul className="mp-rem-points">
          {days.length > 0 && (
            <li>
              <Check />
              {t('ask.thresholds', { times })}
            </li>
          )}
          {settings.kitReviewEnabled && (
            <li>
              <Check />
              {t('ask.kitReview', { count: settings.kitReviewIntervalMonths })}
            </li>
          )}
          <li>
            <Check />
            {t('ask.nothingElse')}
          </li>
        </ul>

        <div className="mp-rem-actions">
          <button
            type="button"
            className="mp-rem-btn"
            onClick={onAllow}
            data-testid="prepermission-allow"
          >
            {t('ask.allow')}
          </button>
          <button
            type="button"
            className="mp-rem-btn mp-rem-btn--plain"
            onClick={onNotNow}
            data-testid="prepermission-not-now"
          >
            {t('ask.notNow')}
          </button>
        </div>
        <p className="mp-rem-note">{md ? t('ask.confirmAndroid') : t('ask.confirmIos')}</p>
      </section>
    </div>,
    document.body,
  );
}
