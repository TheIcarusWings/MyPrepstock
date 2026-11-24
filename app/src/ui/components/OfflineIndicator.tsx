// SPDX-License-Identifier: GPL-3.0-only
// OfflineIndicator (docs/architecture.md 16.2 O1): a conditional state, rendered only while the
// device is offline and nothing otherwise. Neutral, never alarming.
//   variant "quiet": icon and word, no pill (Dashboard, where nothing needs a connection)
//   variant "chip":  the same in a rounded pill (screens where a lookup waits for a connection)
// The visible word is short; the full sentence is the accessible name, passed by the screen
// because it differs per screen ("Everything works. Only new barcode lookups wait ...").
import { useTranslation } from 'react-i18next';
import { useOnline } from '../hooks/useOnline';
import './OfflineIndicator.css';

export interface OfflineIndicatorProps {
  /** Sentence announced for the indicator. */
  label: string;
  variant?: 'quiet' | 'chip';
  /** Icon size in px (15 on iOS, 18 on Material). */
  iconSize?: number;
}

export function OfflineIndicator({ label, variant = 'quiet', iconSize = 15 }: OfflineIndicatorProps) {
  const { t } = useTranslation();
  const online = useOnline();
  if (online) return null;
  return (
    <span
      className={`mp-offline mp-offline--${variant}`}
      role="status"
      data-testid="offline-indicator"
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 9 6.8M12.5 6A6 6 0 0 1 18 10a4 4 0 0 1 2.5 6.5M17 18H7M3 3l18 18" />
      </svg>
      <span aria-hidden="true">{t('status.offline')}</span>
      <span className="mp-offline__sr">{label}</span>
    </span>
  );
}
