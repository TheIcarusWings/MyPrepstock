// SPDX-License-Identifier: GPL-3.0-only
// The one-line summaries under the Settings rows: "2 adults, 1 child, 1 dog" and "90, 30 and 7 days
// before · kit review 14 Mar 2027". Parts are translated messages; only list punctuation is joined here.
import { nextReviewDate } from '../../../domain/kitReview';
import type { Household, LocalDate, Pet, Settings } from '../../../domain/types';
import i18n from '../../../i18n';
import { formatList, getFormatLocale } from '../../../i18n/format';
import { localDateOfInstant } from '../item/format';

/** A translate function for run-time keys (the typed `t` cannot take them). */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

/** "2 adults, 1 child, 1 dog": zero counts are left out. */
export function householdSummary(
  t: Translate,
  household: Pick<Household, 'adults' | 'children'>,
  pets: readonly Pick<Pet, 'type'>[],
): string {
  const count = (type: Pet['type']) => pets.filter((p) => p.type === type).length;
  const parts: Array<[string, number]> = [
    ['settings:household.adults', household.adults],
    ['settings:household.children', household.children],
    ['settings:household.dog', count('dog')],
    ['settings:household.cat', count('cat')],
    ['settings:household.otherPet', count('other')],
  ];
  return formatList(
    parts.filter(([, n]) => n > 0).map(([key, n]) => t(key, { count: n })),
    'enumeration',
  );
}

/** "90, 30 and 7" in the formatting locale ("90, 30 e 7" in pt-PT). */
export function daysList(days: readonly number[]): string {
  const locale = getFormatLocale(i18n.language || 'en');
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(
    days.map((d) => String(d)),
  );
}

/** The Reminders row detail. `reviewDate` is already formatted (or null when no review is planned). */
export function reminderSummary(
  t: Translate,
  settings: Settings,
  reviewDate: string | null,
): string {
  if (!settings.remindersEnabled) return t('settings:reminders.off');
  const days = settings.alertThresholds.filter((x) => x.enabled).map((x) => x.days);
  const parts: string[] = [];
  if (days.length > 0) parts.push(t('settings:reminders.daysBefore', { times: daysList(days) }));
  if (settings.kitReviewEnabled && reviewDate !== null) {
    parts.push(
      t(parts.length > 0 ? 'settings:reminders.kitReview' : 'settings:reminders.kitReviewFirst', {
        date: reviewDate,
      }),
    );
  }
  return parts.length > 0 ? parts.join(' · ') : t('settings:reminders.off');
}

/**
 * Next kit review (§4.11): the interval after the last completed review, else after the day
 * onboarding was completed. Null when the review reminder is off or there is no anchor yet.
 */
export function nextKitReviewDate(
  settings: Pick<
    Settings,
    'kitReviewEnabled' | 'kitReviewIntervalMonths' | 'onboardingCompletedAt'
  >,
  lastCompletedOn: LocalDate | null,
): LocalDate | null {
  if (!settings.kitReviewEnabled) return null;
  const onboardedOn =
    settings.onboardingCompletedAt === null
      ? null
      : localDateOfInstant(settings.onboardingCompletedAt);
  return nextReviewDate(
    lastCompletedOn === null ? [] : [{ completedOn: lastCompletedOn, deletedAt: null }],
    onboardedOn,
    settings.kitReviewIntervalMonths,
  );
}
