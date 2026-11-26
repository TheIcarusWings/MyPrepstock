// SPDX-License-Identifier: GPL-3.0-only
// Notification text (docs/architecture.md 10.3.1 rule 3): translated when the reminder is scheduled,
// in the app language; a language change triggers a reconcile, which replaces changed text.
import i18n, { loadNamespaces } from '../../i18n';
import { countText } from '../../i18n/format';
import { daysBetween } from '../../domain/dates';
import type { PlannedReminderDraft } from '../../domain/reminders';
import { thresholdPosition } from '../../domain/reminders';
import { liveBags } from '../../domain/bag';
import { LANGUAGE_INFO } from '../../domain/languages';
import type { Batch, Language, Location, Product, Settings } from '../../domain/types';

export interface TextContext {
  language: Language;
  settings: Pick<Settings, 'alertThresholds'>;
  products: readonly Product[];
  batches: readonly Batch[];
  locations: readonly Location[];
}

type T = (key: string, options?: Record<string, unknown>) => string;

/** The notification namespaces are a lazy chunk; load them (once) before writing text. */
export function loadNotificationText(): Promise<void> {
  return loadNamespaces(['notifications']);
}

function translator(language: Language): T {
  const fixed = i18n.getFixedT(language);
  return (key, options) => (fixed as unknown as T)(key, options);
}

export async function channelName(): Promise<string> {
  await loadNotificationText();
  return translator((i18n.language || 'en') as Language)('notifications:channel');
}

function listOf(t: T, items: readonly string[]): string {
  const [first = '', second = ''] = items;
  if (items.length <= 1) return first;
  if (items.length === 2) return t('notifications:names.two', { first, second });
  return t('notifications:names.more', { first, second, count: items.length - 2 });
}

function placeList(language: Language, names: readonly string[]): string {
  return new Intl.ListFormat(LANGUAGE_INFO[language].bcp47, {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}

function quantityOf(t: T, language: Language, product: Product, count: number): string {
  const word =
    product.unit === 'custom' ? (product.unitLabel ?? '').trim() : t(`units:${product.unit}`, { count });
  return countText(count, word, language);
}

function locationLabel(t: T, location: Location | undefined): string {
  if (!location) return '';
  return location.name ?? t(`locations:${location.nameKey ?? ''}`);
}

/** Title and body of one reminder (§10.3.1 rule 3). */
export function reminderText(
  draft: PlannedReminderDraft,
  ctx: TextContext,
): { title: string; body: string } {
  const t = translator(ctx.language);
  const bags = liveBags(ctx.locations);
  if (draft.kind === 'kitReview') {
    // Go-bag G 7.1 rule 3: the review includes the bags.
    const body =
      bags.length === 0
        ? t('notifications:kit.body')
        : t('notifications:kitReview.bodyWithBags', { count: bags.length, bag: locationLabel(t, bags[0]) });
    return { title: t('notifications:kit.title'), body };
  }
  const products = new Map(ctx.products.map((p) => [p.id, p]));
  const locations = new Map(ctx.locations.map((l) => [l.id, l]));
  const batches = draft.batchIds
    .map((id) => ctx.batches.find((b) => b.id === id))
    .filter((b): b is Batch => b !== undefined);

  // Distinct products, in the order of their first batch.
  const productIds = [...new Set(batches.map((b) => b.productId))];
  const first = products.get(productIds[0] ?? '');
  const single = productIds.length === 1 && first !== undefined;
  const count = single ? batches.reduce((n, b) => n + b.quantity, 0) : productIds.length;
  const quantity = single ? quantityOf(t, ctx.language, first, count) : '';
  const place = placeList(ctx.language, [
    ...new Set(batches.map((b) => locationLabel(t, locations.get(b.locationId)))),
  ]);
  const name = first?.name ?? '';
  const names = listOf(
    t,
    productIds.map((id) => products.get(id)?.name ?? ''),
  );

  if (draft.kind === 'snooze') {
    const fireDate = draft.fireAtLocal.slice(0, 10);
    const days = daysBetween(fireDate, draft.dueDate);
    const when = days > 0 ? 'future' : days === 0 ? 'today' : 'past';
    const refill = first?.kind === 'waterContainer';
    return {
      title: t('notifications:snooze.title', { name }),
      body: t(refill ? 'notifications:snooze.refill' : 'notifications:snooze.expiry', {
        quantity,
        place,
        count,
        when,
        days: Math.abs(days),
      }),
    };
  }

  const days = draft.thresholdDays ?? 0;
  const position = thresholdPosition(ctx.settings.alertThresholds, draft.thresholdDays);
  const ns = draft.kind === 'refill' ? 'refill' : 'expiry';
  if (single) {
    return {
      title: t(`notifications:${ns}.title`, { position, name }),
      body: t(`notifications:${ns}.body`, { quantity, place, count, days }),
    };
  }
  // Go-bag G 7.1 rule 2: a grouped body says how many of the items are in bags.
  const bagIds = new Set(bags.map((b) => b.id));
  const inBags = new Map<string, string>();
  for (const b of batches) if (bagIds.has(b.locationId)) inBags.set(b.productId, b.locationId);
  const bagPlaces = new Set(inBags.values());
  const [onlyBag] = [...bagPlaces];
  const bagSentence =
    inBags.size === 0
      ? ''
      : ` ${t('notifications:group.inBag', {
          count: inBags.size,
          bag: bagPlaces.size === 1 ? locationLabel(t, locations.get(onlyBag ?? '')) : 'multiple',
        })}`;
  return {
    title: t(`notifications:${ns}.titleMany`, { position, count }),
    body: `${t(`notifications:${ns}.bodyMany`, { names, days })}${bagSentence}`,
  };
}
