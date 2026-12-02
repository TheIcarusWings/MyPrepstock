// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard body (docs/architecture.md 19 T8; artboards Dashboard, Dashboard-Empty,
// Dashboard-PT, Dashboard-Android). Everything it prints is computed by the caller from the domain
// read models and passed in; it keeps no state and reads no data, so the same view renders the
// populated screen, the empty state (S1), "target met" (S2) and "nothing expires" (S3).
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GapRow } from '../../../domain/readiness';
import { meterFill } from '../../../domain/readiness';
import type {
  Household,
  IllustrationId,
  Location,
  Pet,
  PetType,
  Product,
  Readiness,
  ResourceCover,
  Settings,
} from '../../../domain/types';
import {
  formatDays,
  formatKcal,
  formatList,
  formatNumber,
  formatQuantity,
  formatVolume,
  joinSentences,
} from '../../../i18n/format';
import { Icon, type IconName } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import type { DueEntry, DueList } from '../../hooks/useReadiness';
import type { AppMode } from '../../theme/mode';
import { ImageSlot } from '../../illustrations/ImageSlot';
import type { InAppReminder } from '../reminders/inApp';
import { DashboardIcon } from './DashboardIcons';
import {
  ADD_ROUTE,
  ESSENTIALS_ROUTE,
  EXPIRING_ROUTE,
  INVENTORY_ROUTE,
  NOT_COUNTED_ROUTE,
  scanRoute,
} from './destinations';
import { formatDaysPlain, formatMass } from './format';
import {
  dayCells,
  expiringRows,
  foodTerms,
  limitingView,
  notCountedGroups,
  notCountedKind,
  petCounts,
  waterTerms,
  type ArithTerm,
  type ResourceRef,
} from './model';
import './dashboard.css';

export interface DashboardData {
  household: Household;
  pets: readonly Pet[];
  settings: Settings;
  readiness: Readiness;
  gaps: readonly GapRow[];
  due: DueList;
  /** Live products: names for the not-counted list, the unit of the water example. */
  products: readonly Product[];
  /** False while no product has stock: the empty state (S1). */
  hasStock: boolean;
  /** In-app reminders that are due (§10.3.7): on the PWA, and while notifications are off. */
  reminders?: readonly InAppReminder[];
  /**
   * Go-bag G 3.3: what the bags that count toward home add to each meter ("Includes 3 L in the
   * Go-bag"). Absent or empty without such a bag: nothing is shown.
   */
  meterNotes?: {
    water: string | null;
    food: string | null;
    petFood: Partial<Record<PetType, string | null>>;
  };
  /**
   * The shopping list row under the gap card (docs/design/shopping-list.md SL 4 entry 1, artboard
   * 129), counted with scope All. Absent while it loads.
   */
  shopping?: ShoppingRowData;
}

export interface ShoppingRowData {
  toBuy: number;
  basket: number;
  total: number;
  gaps: number;
  replace: number;
  essentials: number;
  yours: number;
  mode: 'plan' | 'shop';
  /** The list, the list in shop mode, and "Add what you bought". */
  paths: { list: string; shop: string; bought: string };
}

export interface DashboardViewProps {
  data: DashboardData;
  mode: AppMode;
  /** Translated label of a checklist line (`presets` namespace). */
  essentialLabel: (labelKey: string) => string;
  onNavigate: (path: string) => void;
  onStartChecklist: () => void;
  checklist: 'idle' | 'working' | 'failed';
  /** ✕ on an in-app reminder. */
  onDismissReminder?: (key: string) => void;
  /**
   * The desktop web layout (docs/design/desktop-web.md §4.1): the page title moves into the content
   * and the sections become blocks of a 12-column grid. Unset on the phone: the tree is unchanged.
   */
  desktopTitle?: string;
  /**
   * Go-bag G 8.1 item 1: the "At home | <bag>" switch, under the title row on the phone and in the
   * header's end slot on desktop. Unset while no bag exists: the page is unchanged.
   */
  scope?: ReactNode;
  /** Go-bag G 8.1 item 3: the bag view replaces the home sections while a bag is selected. */
  bagView?: ReactNode;
}

/** A block of the desktop grid; on the phone, nothing (the children render as they always did). */
function Blk({ on, name, children }: { on: boolean; name: string; children: ReactNode }) {
  if (!on) return <Fragment>{children}</Fragment>;
  return <div className={`mp-dash__blk mp-dash__blk--${name}`}>{children}</div>;
}

export function DashboardView(props: DashboardViewProps) {
  const { data, mode } = props;
  const { t } = useTranslation('dashboard');
  const { household, pets, settings } = data;
  const days = settings.targetDays;
  const md = mode === 'md';

  const petLine = petCounts(pets).map((p) => t(`pets.${p.type}`, { count: p.count }));
  const people = [
    household.adults > 0 ? t('household.adults', { count: household.adults }) : null,
    household.children > 0 ? t('household.children', { count: household.children }) : null,
    ...petLine,
  ].filter((part): part is string => part !== null);

  const sub = (
    <p className="mp-dash__sub" data-testid="dashboard-household">
      {t('household.summary', { household: formatList(people, 'enumeration'), days })}
    </p>
  );
  if (props.desktopTitle !== undefined) {
    return (
      <div className="mp-dash mp-dash--desk" data-testid="dashboard" data-mode={mode}>
        <header className="mp-desk-head">
          <div className="mp-desk-head__titles">
            <h1 className="mp-desk-head__title" tabIndex={-1} data-desk-heading>
              {props.desktopTitle}
            </h1>
            {sub}
          </div>
          {/* desktop-web.md §4.1 rule 2: the header's end slot holds the go-bag switch. */}
          {props.scope && <div className="mp-desk-head__end">{props.scope}</div>}
        </header>
        {props.bagView ? (
          <div className="mp-dash__grid mp-dash__grid--bag">{props.bagView}</div>
        ) : (
          <div className={`mp-dash__grid${data.hasStock ? '' : ' mp-dash__grid--empty'}`}>
            {data.hasStock ? <Populated {...props} /> : <Empty {...props} />}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="mp-dash" data-testid="dashboard" data-mode={mode}>
      {sub}
      {props.scope}
      {props.bagView ?? (data.hasStock ? <Populated {...props} /> : <Empty {...props} />)}
      {md && <div className="mp-dash__fab-room" aria-hidden="true" />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Populated                                                           */
/* ------------------------------------------------------------------ */

function Populated(props: DashboardViewProps) {
  const { data, mode, onNavigate } = props;
  const { t } = useTranslation('dashboard');
  const { readiness, settings } = data;
  const cells = dayCells(readiness.coverDays, settings.targetDays);
  const headline = readiness.coverDays === null ? 0 : Math.floor(readiness.coverDays);
  const limiting = limitingView(readiness);

  const desk = props.desktopTitle !== undefined;
  return (
    <>
      <section className="mp-grp mp-dash__ready" aria-label={t('readiness.label')}>
        <div className="mp-dash__hl">
          <span className="mp-dash__eyebrow">{t('readiness.label')}</span>
          <span className="mp-dash__headline" data-testid="headline">
            {t('readiness.headline', { days: headline })}
          </span>
          <span className="mp-dash__of">{t('readiness.ofTarget', { days: settings.targetDays })}</span>
        </div>
        <DayCells
          total={cells.total}
          filled={cells.filled}
          label={t('readiness.daysA11y', { covered: headline, target: settings.targetDays })}
        />
        {limiting && <LimitingLine view={limiting} />}
      </section>

      {mode === 'ios' && !desk && (
        <div className="mp-dash__actions">
          <a
            className="mp-btn"
            href={scanRoute(mode)}
            data-testid="action-scan"
            onClick={link(onNavigate, scanRoute(mode))}
          >
            <Icon name="scan" size={20} />
            {t('actions.scan')}
          </a>
          <a
            className="mp-btn mp-btn--tonal"
            href={ADD_ROUTE}
            data-testid="action-add"
            onClick={link(onNavigate, ADD_ROUTE)}
          >
            <DashboardIcon name="plus" size={20} />
            {t('actions.addManually')}
          </a>
        </div>
      )}

      <Blk on={desk} name="reminders">
        <RemindersArea {...props} />
      </Blk>

      <Blk on={desk} name="coverage">
        <h2 className="mp-sec">{t('coverage.heading')}</h2>
        <CoverageCard {...props} />
      </Blk>

      <Blk on={desk} name="gaps">
        <GapCard {...props} />
        <ShoppingRow {...props} />
      </Blk>

      <Blk on={desk} name="expiring">
        <ExpiringCard {...props} />
      </Blk>
    </>
  );
}

function LimitingLine({ view }: { view: NonNullable<ReturnType<typeof limitingView>> }) {
  const { t } = useTranslation('dashboard');
  const names = view.first.map((r) => resourceName(t, r));
  const first = t('readiness.limiting.first', {
    names: capitalise(formatList(names, 'and')),
    count: names.length,
  });
  const also = view.alsoLasts
    ? t('readiness.limiting.alsoLasts', {
        name: capitalise(resourceName(t, { kind: view.alsoLasts.resource })),
        days: view.alsoLasts.days,
      })
    : '';
  return (
    <p className="mp-dash__limiting" data-testid="limiting">
      {joinSentences([first, also])}
    </p>
  );
}

type T = ReturnType<typeof useTranslation<'dashboard'>>['t'];

function resourceName(t: T, r: ResourceRef): string {
  if (r.kind === 'petFood') return t('resource.petFood', { type: r.petType });
  return t(`resource.${r.kind}`);
}

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function DayCells({ total, filled, label }: { total: number; filled: number; label: string }) {
  return (
    <div
      className="mp-days"
      role="img"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, total)}, minmax(0, 1fr))` }}
      data-testid="day-cells"
      data-filled={filled}
    >
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? 'mp-days__on' : undefined} />
      ))}
    </div>
  );
}

/** An internal link: a real `href` for the platform, routed in-app on a plain click. */
function link(onNavigate: (path: string) => void, path: string) {
  return (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(path);
  };
}

/* ------------------------------------------------------------------ */
/* Reminders (§10.3.7)                                                 */
/* ------------------------------------------------------------------ */

/** Reminders listed on the card before "N more reminders". */
const REMINDERS_SHOWN = 3;

/**
 * The in-app reminder card, above "Expiring soon" (§10.3.7): one row per due reminder; a tap opens
 * Expiring, the item or the Kit review, ✕ dismisses it. Empty (and hidden) when nothing is due, and
 * whenever the system delivers the reminders as notifications.
 */
function RemindersArea({ data, mode, onNavigate, onDismissReminder }: DashboardViewProps) {
  const { t } = useTranslation('dashboard');
  const all = data.reminders ?? [];
  // The card stays short: the soonest few, then a row to the Expiring tab, which lists them all.
  const rows = all.slice(0, REMINDERS_SHOWN);
  const more = all.length - rows.length;
  if (all.length === 0) {
    return <section data-testid="dashboard-reminders" aria-label={t('reminders.a11y')} hidden />;
  }
  return (
    <section data-testid="dashboard-reminders" aria-label={t('reminders.a11y')}>
      <h2 className="mp-sec">{t('reminders.heading')}</h2>
      <div className="mp-grp">
        {rows.map((row) => {
          const { title, detail } = reminderLines(t, row);
          return (
            <div key={row.key} className="mp-row mp-row--rem" data-testid="reminder-row" data-key={row.key}>
              <a className="mp-rem__open" href={row.route} onClick={link(onNavigate, row.route)}>
                <span className="mp-ic" aria-hidden="true">
                  <DashboardIcon name="bell" size={18} />
                </span>
                <span className="mp-g">
                  <span className="mp-t">{title}</span>
                  <span className="mp-d">{detail}</span>
                </span>
              </a>
              {onDismissReminder && (
                <button
                  type="button"
                  className="mp-rem__dismiss"
                  aria-label={t('reminders.dismissA11y', { name: title })}
                  data-testid="reminder-dismiss"
                  onClick={() => onDismissReminder(row.key)}
                >
                  <DashboardIcon name="close" size={18} />
                </button>
              )}
            </div>
          );
        })}
        {more > 0 && (
          <a
            className="mp-row mp-row--link"
            href={EXPIRING_ROUTE}
            data-testid="reminders-more"
            onClick={link(onNavigate, EXPIRING_ROUTE)}
          >
            <span className="mp-t mp-row__grow">{t('reminders.more', { count: more })}</span>
            {mode === 'ios' && (
              <span className="mp-ch">
                <DashboardIcon name="chevron" />
              </span>
            )}
          </a>
        )}
      </div>
    </section>
  );
}

function reminderLines(t: T, row: InAppReminder): { title: string; detail: string } {
  if (row.kind === 'kitReview') return { title: t('reminders.kitTitle'), detail: t('reminders.kitDetail') };
  const title = row.more > 0 ? t('reminders.many', { first: row.name ?? '', count: row.more }) : (row.name ?? '');
  const days = Math.max(0, row.daysLeft);
  const detail =
    row.kind === 'refill'
      ? row.daysLeft < 0
        ? t('reminders.refillOverdue', { days: -row.daysLeft })
        : t('reminders.refillIn', { days })
      : row.daysLeft < 0
        ? t('reminders.expired', { days: -row.daysLeft })
        : t('reminders.expiresIn', { days });
  return { title, detail };
}

/* ------------------------------------------------------------------ */
/* Coverage (§8.2)                                                     */
/* ------------------------------------------------------------------ */

function CoverageCard(props: DashboardViewProps) {
  const { data, onNavigate } = props;
  const { t } = useTranslation('dashboard');
  const { readiness, household, pets, settings } = data;
  const water = readiness.water;
  const food = readiness.food;

  const waterArith = t('arith.waterTotal', {
    terms: waterTerms(household, pets, settings)
      .map((term) => arithTerm(t, term, (ml) => formatVolume(ml)))
      .join(' + '),
    total: formatVolume(water.perDay),
  });
  const foodArith = t('arith.foodTotal', {
    terms: foodTerms(household, settings)
      .map((term) => arithTerm(t, term, (kcal) => formatNumber(kcal)))
      .join(' + '),
    total: formatNumber(food.perDay),
  });

  return (
    <div className="mp-grp" data-testid="coverage">
      <div className="mp-cov" data-testid="cover-water">
        <CoverHead
          photo="bottledWater"
          name={t('coverage.water')}
          amount={t('coverage.of', { stock: formatVolume(water.stock), target: formatVolume(water.target) })}
          cover={water}
        />
        <Meter
          value={meterFill(water)}
          label={t('coverage.waterA11y', {
            stock: formatNumber(water.stock / 1000, { maximumFractionDigits: 1 }),
            target: formatNumber(water.target / 1000, { maximumFractionDigits: 1 }),
          })}
        />
        <div className="mp-cap">
          <p className="mp-dash__d mp-num" data-testid="arith-water">
            {waterArith}
          </p>
          <span className="mp-num mp-cap__rest">
            {water.met ? t('coverage.met') : t('coverage.short', { amount: formatVolume(water.short) })}
          </span>
        </div>
        {data.meterNotes?.water && (
          <p className="mp-dash__d mp-num" data-testid="note-water">
            {data.meterNotes.water}
          </p>
        )}
      </div>

      <div className="mp-cov" data-testid="cover-food">
        <CoverHead
          photo="cans"
          name={t('coverage.food')}
          amount={t('coverage.ofKcal', { stock: formatNumber(food.stock), target: formatNumber(food.target) })}
          cover={food}
        />
        <Meter
          value={meterFill(food)}
          label={t('coverage.foodA11y', {
            stock: formatNumber(food.stock),
            target: formatNumber(food.target),
          })}
        />
        <div className="mp-cap">
          <p className="mp-dash__d mp-num" data-testid="arith-food">
            {foodArith}
          </p>
          <span className="mp-num mp-cap__rest">
            {food.met ? t('coverage.met') : t('coverage.short', { amount: formatKcal(food.short) })}
          </span>
        </div>
        {data.meterNotes?.food && (
          <p className="mp-dash__d mp-num" data-testid="note-food">
            {data.meterNotes.food}
          </p>
        )}
      </div>

      {readiness.petFood.map(({ petType, cover }) => (
        <PetFoodRow
          key={petType}
          petType={petType}
          cover={cover}
          note={data.meterNotes?.petFood[petType] ?? null}
          onOpen={() => onNavigate(INVENTORY_ROUTE)}
        />
      ))}
    </div>
  );
}

function arithTerm(t: T, term: ArithTerm, amount: (value: number) => string): string {
  let item: string;
  if (term.kind === 'pet') item = t(`pets.${term.petType}`, { count: term.count });
  else if (term.kind === 'people') item = t('arith.people', { count: term.count });
  else if (term.kind === 'adults') item = t('household.adults', { count: term.count });
  else item = t('household.children', { count: term.count });
  return t('arith.term', { item, amount: amount(term.amount) });
}

function CoverHead({
  photo,
  name,
  amount,
  cover,
}: {
  photo: IllustrationId;
  name: string;
  amount: string;
  cover: ResourceCover;
}) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="mp-cov__head">
      <ImageSlot id={photo} size="tileS" photo decorative />
      <span className="mp-cov__txt">
        <span className="mp-cov__name">{name}</span>
        <span className="mp-num mp-cov__amount">{amount}</span>
      </span>
      <span className="mp-num mp-cov__days">
        {cover.days === null ? '–' : t('coverage.days', { value: formatDays(cover.days) })}
      </span>
    </div>
  );
}

function PetFoodRow({
  petType,
  cover,
  note,
  onOpen,
}: {
  petType: PetType;
  cover: ResourceCover;
  /** Go-bag G 3.3: "Includes 500 g in the Go-bag". */
  note: string | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation('dashboard');
  const base =
    cover.perDay > 0
      ? t('petFood.detail', { stock: formatMass(cover.stock), perDay: formatMass(cover.perDay) })
      : t('petFood.stockOnly', { stock: formatMass(cover.stock) });
  const detail = note ? `${base} · ${note}` : base;
  return (
    <a
      className="mp-row"
      href={INVENTORY_ROUTE}
      data-testid={`cover-petfood-${petType}`}
      onClick={link(onOpen, INVENTORY_ROUTE)}
    >
      <span className="mp-ic">
        <Icon name="paw" size={18} />
      </span>
      <span className="mp-g">
        <span className="mp-t mp-t--strong">{t('petFood.name', { type: petType })}</span>
        <span className="mp-d mp-num">{detail}</span>
      </span>
      {cover.days !== null && (
        <span className={`mp-badge ${cover.met ? 'mp-badge--ok' : 'mp-badge--plain'} mp-num`}>
          {cover.met && <DashboardIcon name="check" size={14} />}
          {t('coverage.days', { value: formatDaysPlain(cover.days) })}
        </span>
      )}
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Gap list (§8.12)                                                    */
/* ------------------------------------------------------------------ */

function GapCard(props: DashboardViewProps) {
  const { data, mode } = props;
  const { t } = useTranslation('dashboard');
  const days = data.settings.targetDays;
  const md = mode === 'md';

  if (data.gaps.length === 0) {
    // S2: all targets met and nothing missing.
    return (
      <div className="mp-grp mp-gap-met" data-testid="gap-met">
        <div className="mp-row mp-row--static">
          <span className="mp-ic">
            <DashboardIcon name="check" />
          </span>
          <span className="mp-t">{t('gap.allMet', { days })}</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <h2 className="mp-sec">
        <span>{t('gap.heading', { days })}</span>
        {!md && (
          <span className="mp-sec__count" data-testid="gap-count">
            {t('gap.count', { count: data.gaps.length })}
          </span>
        )}
      </h2>
      <div className="mp-grp" data-testid="gaps">
        {data.gaps.map((gap) => (
          <GapItem key={gapKey(gap)} gap={gap} {...props} />
        ))}
      </div>
    </>
  );
}

function gapKey(gap: GapRow): string {
  return gap.kind === 'petFood' ? `petFood:${gap.petType}` : gap.kind;
}

function GapItem({ gap, data, mode, onNavigate, essentialLabel }: { gap: GapRow } & DashboardViewProps) {
  const { t } = useTranslation('dashboard');
  const productName = new Map(data.products.map((p) => [p.id, p.name]));
  const productById = new Map(data.products.map((p) => [p.id, p]));

  let icon: IconName | 'info';
  let title: string;
  let detail: string | null = null;
  let value: string | null = null;
  let to: string = ADD_ROUTE;

  switch (gap.kind) {
    case 'water': {
      icon = 'water';
      title = t('gap.water.title', { amount: formatVolume(gap.short) });
      const product = gap.example ? productById.get(gap.example.productId) : undefined;
      if (gap.example && product) {
        detail = t('gap.water.example', {
          quantity: formatQuantity(gap.example.count, product.unit, product.unitLabel),
          volume: formatVolume(gap.example.volumeMl),
        });
      }
      break;
    }
    case 'food':
      icon = 'tank';
      title = t('gap.food.title', { amount: formatNumber(gap.short) });
      detail = t('gap.food.extra', { days: gap.extraDays });
      break;
    case 'petFood':
      icon = 'paw';
      title = t('gap.petFood.title', { type: gap.petType, amount: formatMass(gap.short) });
      break;
    case 'essentials':
      icon = 'radio';
    {
      // add-essentials.md E 3 entry 1: the row is the action, like "Add 17.5 L of water"; it opens
      // the picker. The count is every unmet line (water and food included), as the picker's.
      icon = 'radio';
      const left = gap.total - gap.met;
      title = t('gap.essentials.title', { count: left });
      const labels = gap.missing.map((m) => essentialLabel(m.item.labelKey));
      const shown = labels.slice(0, 3);
      const more = left - shown.length;
      detail =
        more > 0
          ? t('gap.essentials.names', { items: formatList(shown, 'enumeration'), count: more })
          : formatList(shown, 'enumeration');
      value = t('gap.essentials.progress', {
        met: formatNumber(gap.met),
        total: formatNumber(gap.total),
      });
      to = ESSENTIALS_ROUTE;
      break;
    }
    case 'notCounted':
      icon = 'info';
      title = t('gap.notCounted.title', { kind: notCountedKind(gap.items), count: gap.items.length });
      detail = notCountedGroups(gap.items)
        .map((g) =>
          t('gap.notCounted.line', {
            reason: t(`gap.notCounted.reason.${g.reason}`),
            names: formatList(
              g.productIds.map((id) => productName.get(id) ?? ''),
              'enumeration',
            ),
          }),
        )
        .join(' · ');
      to = NOT_COUNTED_ROUTE;
      break;
  }

  return (
    <a
      className="mp-row"
      href={to}
      data-testid={`gap-${gapKey(gap)}`}
      onClick={link(onNavigate, to)}
    >
      <span className="mp-ic">
        {icon === 'info' ? <DashboardIcon name="info" /> : <Icon name={icon} size={18} />}
      </span>
      <span className="mp-g">
        <span className="mp-t">{title}</span>
        {detail && <span className="mp-d">{detail}</span>}
      </span>
      {value && <span className="mp-v mp-num mp-v--small">{value}</span>}
      {mode === 'ios' && (
        <span className="mp-ch">
          <DashboardIcon name="chevron" />
        </span>
      )}
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Shopping list row (docs/design/shopping-list.md SL 4 entry 1)       */
/* ------------------------------------------------------------------ */

function ShoppingRow({ data, mode, onNavigate }: DashboardViewProps) {
  const { t } = useTranslation('dashboard');
  const s = data.shopping;
  if (!s) return null;
  let detail: string;
  let to = s.paths.list;
  if (s.mode === 'shop') {
    detail = t('shopping.continue', { done: s.basket, total: s.total });
    to = s.paths.shop;
  } else if (s.basket > 0) {
    detail = t('shopping.bought', { count: s.basket });
    to = s.paths.bought;
  } else if (s.toBuy === 0) {
    detail = t('shopping.nothing');
  } else {
    const parts = [
      s.gaps > 0 ? t('shopping.parts.gaps', { count: s.gaps }) : null,
      s.replace > 0 ? t('shopping.parts.replace', { count: s.replace }) : null,
      s.essentials > 0 ? t('shopping.parts.essentials', { count: s.essentials }) : null,
      s.yours > 0 ? t('shopping.parts.yours', { count: s.yours }) : null,
    ].filter((x): x is string => x !== null);
    detail = t('shopping.summary', { count: s.toBuy, parts: formatList(parts, 'enumeration') });
  }
  return (
    <>
      <div className="mp-grp mp-dash__shop">
        <a className="mp-row mp-dash__shoprow" href={to} data-testid="dashboard-shopping" onClick={link(onNavigate, to)}>
          <span className="mp-ic mp-dash__shopic">
            <Icon name="cart" size={18} />
          </span>
          <span className="mp-g">
            <span className="mp-t mp-t--strong">{t('shopping.title')}</span>
            <span className="mp-d mp-num" data-testid="dashboard-shopping-detail">
              {detail}
            </span>
          </span>
          {mode === 'ios' && (
            <span className="mp-ch">
              <DashboardIcon name="chevron" />
            </span>
          )}
        </a>
      </div>
      <p className="mp-dash__foot">{t('shopping.foot')}</p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Expiring soon (§8.4)                                                */
/* ------------------------------------------------------------------ */

function ExpiringCard({ data, mode, onNavigate }: DashboardViewProps) {
  const { t } = useTranslation('dashboard');
  const { t: tLoc } = useTranslation('locations');
  const rows = expiringRows(data.due);
  const locationName = (location: Location | undefined): string => {
    if (!location) return '';
    return location.name ?? (location.nameKey ? tLoc(location.nameKey as 'pantry') : '');
  };

  return (
    <>
      <h2 className="mp-sec">{t('expiring.heading')}</h2>
      <div className="mp-grp" data-testid="expiring">
        {rows.length === 0 && (
          <div className="mp-row mp-row--static" data-testid="expiring-empty">
            <span className="mp-d mp-d--body">
              {t('expiring.empty', { days: data.settings.alertThresholds[0].days })}
            </span>
          </div>
        )}
        {rows.map((entry) => (
          <ExpiringRow key={entry.batch.id} entry={entry} location={locationName(entry.location)} onNavigate={onNavigate} />
        ))}
        {data.due.summary.toAct > 0 && (
          <a
            className="mp-row mp-row--link"
            href={EXPIRING_ROUTE}
            data-testid="expiring-see-all"
            onClick={link(onNavigate, EXPIRING_ROUTE)}
          >
            <span className="mp-t mp-row__grow">{t('expiring.seeAll', { count: data.due.summary.toAct })}</span>
            {mode === 'ios' && (
              <span className="mp-ch">
                <DashboardIcon name="chevron" />
              </span>
            )}
          </a>
        )}
      </div>
    </>
  );
}

const BUCKET_BADGE = { expired: 'x', d7: '7', d30: '30', d90: '90' } as const;

function ExpiringRow({
  entry,
  location,
  onNavigate,
}: {
  entry: DueEntry;
  location: string;
  onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation('dashboard');
  const { info, batch, product } = entry;
  const bucket = info.bucket === 'expired' || info.bucket === 'd7' || info.bucket === 'd30' ? info.bucket : 'd90';
  const daysLeft = info.daysLeft ?? 0;
  const overdue = daysLeft < 0;

  let badgeText: string;
  if (info.kind === 'refill') {
    badgeText = overdue || daysLeft === 0
      ? t('expiring.refillDue')
      : t('expiring.refillIn', { days: t('expiring.days', { count: daysLeft }) });
  } else if (overdue) {
    badgeText = t('expiring.expired');
  } else if (daysLeft === 0) {
    badgeText = t('expiring.today');
  } else {
    badgeText = t('expiring.days', { count: daysLeft });
  }

  const quantity = overdue
    ? t('expiring.ago', { count: -daysLeft })
    : formatQuantity(batch.quantity, product.unit, product.unitLabel);
  const detail = [quantity, location].filter((part) => part !== '').join(' · ');
  const icon = bucket === 'expired' ? 'xCircle' : bucket === 'd7' ? 'warning' : null;

  return (
    <a
      className="mp-row mp-row--exp"
      href={EXPIRING_ROUTE}
      data-testid="expiring-row"
      onClick={link(onNavigate, EXPIRING_ROUTE)}
    >
      <span className={`mp-badge mp-badge--${BUCKET_BADGE[bucket]}`}>
        {icon ? <DashboardIcon name={icon} size={14} /> : <Icon name="expiring" size={14} />}
        {badgeText}
      </span>
      <span className="mp-exp__name">{product.name}</span>
      <span className="mp-d mp-exp__detail">{detail}</span>
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state (S1)                                                    */
/* ------------------------------------------------------------------ */

function Empty({ data, mode, onNavigate, onStartChecklist, checklist, desktopTitle }: DashboardViewProps) {
  const { t } = useTranslation('dashboard');
  const { readiness, settings } = data;
  const days = settings.targetDays;
  const desk = desktopTitle !== undefined;

  return (
    <>
      <section className="mp-grp mp-dash__ready" aria-label={t('readiness.label')} data-testid="empty-readiness">
        <ImageSlot id="clipboard" size="empty" photo="water" />
        <div className="mp-dash__hl">
          <span className="mp-dash__eyebrow">{t('readiness.label')}</span>
          <span className="mp-dash__headline" data-testid="headline">
            {t('empty.headline')}
          </span>
          <span className="mp-dash__of">{t('empty.covered', { days })}</span>
        </div>
        <DayCells
          total={dayCells(null, days).total}
          filled={0}
          label={t('readiness.daysA11y', { covered: 0, target: days })}
        />
        <p className="mp-dash__limiting">{t('empty.body')}</p>
      </section>

      <Blk on={desk} name="side">
      <div className="mp-grp mp-dash__targets" data-testid="empty-targets">
        <div className="mp-row mp-row--static">
          <span className="mp-ic">
            <Icon name="water" size={18} />
          </span>
          <span className="mp-t mp-t--strong mp-row__grow">{t('coverage.water')}</span>
          <span className="mp-v mp-num">
            {t('coverage.of', { stock: formatNumber(0), target: formatVolume(readiness.water.target) })}
          </span>
        </div>
        <div className="mp-row mp-row--static">
          <span className="mp-ic">
            <Icon name="tank" size={18} />
          </span>
          <span className="mp-t mp-t--strong mp-row__grow">{t('coverage.food')}</span>
          <span className="mp-v mp-num">
            {t('coverage.ofKcal', { stock: formatNumber(0), target: formatNumber(readiness.food.target) })}
          </span>
        </div>
      </div>

      <div className="mp-dash__start">
        <a
          className="mp-btn"
          href={scanRoute(mode)}
          data-testid="empty-scan"
          onClick={link(onNavigate, scanRoute(mode))}
        >
          <Icon name="scan" size={20} />
          {t('empty.scan')}
        </a>
        <button
          type="button"
          className="mp-btn mp-btn--tonal"
          data-testid="empty-checklist"
          disabled={checklist === 'working'}
          onClick={onStartChecklist}
        >
          <DashboardIcon name="checklist" size={20} />
          {t('empty.checklist')}
        </button>
        <a
          className="mp-btn mp-btn--text"
          href={ADD_ROUTE}
          data-testid="empty-add"
          onClick={link(onNavigate, ADD_ROUTE)}
        >
          {t('empty.byHand')}
        </a>
        {checklist === 'failed' && (
          <p className="mp-dash__error" role="alert" data-testid="empty-error">
            {t('empty.saveFailed')}
          </p>
        )}
      </div>
      <ShoppingRow data={data} mode={mode} onNavigate={onNavigate} essentialLabel={(k) => k} onStartChecklist={onStartChecklist} checklist={checklist} />
      </Blk>
    </>
  );
}
