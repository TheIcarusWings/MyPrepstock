// SPDX-License-Identifier: GPL-3.0-only
// ExpiryBadge: the due-date badge of docs/architecture.md 8.4 (Inventory rows; the Expiring list and
// Item detail reuse it). Status is carried by a lightness ladder, an icon and a label, never by hue
// alone (kit.css `.bd`): expired is the darkest fill, then amber, then pale, then outlined, then plain.
import { useTranslation } from 'react-i18next';
import { formatMonth } from '../../../i18n/format';
import type { DueInfo, ExpiryBucket } from '../../../domain/types';
import './ExpiryBadge.css';

/** The part of `DueInfo` the badge needs. */
export type ExpiryBadgeInfo = Pick<DueInfo, 'bucket' | 'kind' | 'daysLeft' | 'dueDate'>;

/** 24 px icon paths from the design kit (Inventory artboard). */
const ICONS: Record<ExpiryBucket, string> = {
  expired: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9l6 6M15 9l-6 6',
  d7: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.1',
  d30: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  d90: 'M5.5 5h13a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.5 10h17M8 3v4M16 3v4',
  later: 'm5 12.5 4.5 4.5L19 7.5',
  none: 'M6 12h12',
};

/**
 * `label` replaces the visible text only (the Expiring list says "24 days ago" and "Refill 18 days");
 * the icon, the ladder step and the accessible description stay those of the bucket.
 */
export function ExpiryBadge({ info, label: labelOverride }: { info: ExpiryBadgeInfo; label?: string }) {
  const { t } = useTranslation('inventory');
  const { bucket, kind, daysLeft, dueDate } = info;
  const count = daysLeft ?? 0;
  const month = dueDate === null ? '' : formatMonth(dueDate.slice(0, 7));

  let label: string;
  let description: string | undefined;
  if (bucket === 'none') {
    label = t('badge.noExpiry');
  } else if (kind === 'refill') {
    label =
      bucket === 'expired'
        ? t('badge.refillOverdue')
        : bucket === 'later'
          ? t('badge.refillOn', { month })
          : t('badge.refillIn', { count });
  } else if (bucket === 'expired') {
    label = t('badge.expired');
  } else if (bucket === 'later') {
    label = month;
    description = t('badge.a11y.expiresOn', { month });
  } else {
    label = t('badge.days', { count });
    description = t('badge.a11y.expiresIn', { count });
  }

  return (
    <span
      className={`mp-bd mp-bd--${bucket}`}
      data-testid="expiry-badge"
      data-bucket={bucket}
      {...(description ? { role: 'img', 'aria-label': description } : {})}
    >
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" focusable="false">
        <path d={ICONS[bucket]} />
      </svg>
      {labelOverride ?? label}
    </span>
  );
}
