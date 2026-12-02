// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard's bag view (docs/design/go-bag.md G 8.1 items 3–4, G 8.9; artboards 29 Dashboard-Bag,
// 30 Dashboard-Bag-Empty, 35 Dashboard-Bag-Android, 72 Dashboard-Bag-Car): the hero card with the
// type and home-cover badges and the readiness in hours, "In this bag" (water, food, pet food when
// included, the weight block with the split suggestion), the kit checklist and "Expiring in this
// bag"; or, for an empty bag, the three targets and the ways to pack it. Pure view: every number
// comes from domain/bag.ts through the caller. Loaded lazily: only households with a bag see it.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BagReadiness, HoursCover } from '../../../domain/bag';
import { bagDays } from '../../../domain/bag';
import type { EssentialStatus, IllustrationId, LiveBag, Pet, PetType, Product, Settings } from '../../../domain/types';
import { formatDate, formatKcal, formatList, formatNumber, formatQuantity, formatVolume, joinSentences } from '../../../i18n/format';
import { inventoryItemPath } from '../../../routes';
import { coverInUnit, formatWeight, targetInUnit } from '../../components/bagText';
import { essentialIcon } from '../../components/essentialIcon';
import { ExpiryBadge } from '../../components/ExpiryBadge';
import { Icon, type IconName } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import type { DueEntry } from '../../hooks/useReadiness';
import { ImageSlot } from '../../illustrations/ImageSlot';
import type { AppMode } from '../../theme/mode';
import { locationName } from '../item/format';
import { DashboardIcon } from './DashboardIcons';
import { formatMass } from './format';
import { waterTerms } from './model';

/** The go-bag photograph of the photo-tile spec (PR #52): the bag card at 72 px, the empty bag at 160 px. */
const BAG_PHOTO = 'goBag' as const;

export interface BagViewData {
  bag: LiveBag;
  readiness: BagReadiness;
  pets: readonly Pet[];
  settings: Settings;
  products: readonly Product[];
  /** Live batches of this bag, most urgent first (any bucket). */
  due: readonly DueEntry[];
  /** Products with a live batch in this bag ("See all 6 items in this bag"). */
  itemCount: number;
  /** The split suggestion was dismissed for the bag's current people and target. */
  splitDismissed: boolean;
}

export interface BagViewProps {
  data: BagViewData;
  mode: AppMode;
  essentialLabel: (labelKey: string) => string;
  /** Internal navigation (an href the platform understands, routed in the app). */
  onNavigate: (path: string) => void;
  paths: {
    scanInto: string;
    newBag: string;
    noWeight: string;
    inventory: string;
    kitLine: (essentialId: string) => string;
    /** The essentials picker scoped to this bag (add-essentials.md E 3 entry 4). */
    picker: string;
  };
  onDismissSplit: () => void;
  onMove: () => void;
  /** Desktop: the blocks of the 12-column grid, and the Edit button inside the hero card. */
  desktop?: { onEdit: () => void } | undefined;
  /**
   * docs/design/shopping-list.md SL 4 entry 5 and SL 17 question 3: a bag's water and food join the
   * shopping list on request; the row asks, or says they are on it and opens the list.
   */
  shopping?: { requested: boolean; onRequest: () => void; onOpen: () => void } | undefined;
}

type T = ReturnType<typeof useTranslation<'dashboard'>>['t'];

function link(onNavigate: (path: string) => void, path: string) {
  return (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(path);
  };
}

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** A block of the desktop grid; on the phone the children render in one column. */
function Blk({ on, name, children }: { on: boolean; name: string; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <div className={`mp-dash__blk mp-dash__blk--${name}`}>{children}</div>;
}

/** "3 days" for a target of whole days, "12 hours" otherwise (G 3.2: the arithmetic's own unit). */
function duration(t: T, targetHours: number): string {
  return targetHours % 24 === 0
    ? t('bag.arith.duration.days', { count: targetHours / 24 })
    : t('bag.arith.duration.hours', { count: targetHours });
}

/** "8 hours", or "0.3 days" for a bag shown in days. */
function rowValue(t: T, cover: HoursCover, unit: BagReadiness['unit']): string {
  if (cover.hours === null) return '–';
  if (unit === 'days') return t('bag.row.days', { value: formatNumber(bagDays(cover.stock, cover.perDay) ?? 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
  return t('bag.row.hours', { value: cover.hours });
}

export function BagView(props: BagViewProps) {
  const { data } = props;
  const desk = props.desktop !== undefined;
  if (data.readiness.isEmpty) return <EmptyBag {...props} desk={desk} />;
  return (
    <>
      <Blk on={desk} name="bag-hero">
        <Hero {...props} />
      </Blk>
      <Blk on={desk} name="bag-in">
        <InThisBag {...props} />
        <BagShopping {...props} />
      </Blk>
      <Blk on={desk} name="bag-kit">
        <KitCard {...props} />
      </Blk>
      <Blk on={desk} name="bag-exp">
        <BagExpiring {...props} />
      </Blk>
    </>
  );
}

/* ------------------------------------------------------------------ shopping list (SL 4 entry 5) */

function BagShopping({ data, shopping, mode }: BagViewProps) {
  const { t } = useTranslation('dashboard');
  if (!shopping) return null;
  const { water, food } = data.readiness;
  if (water.met && food.met && !shopping.requested) return null;
  return (
    <div className="mp-grp mp-dash__shop" data-testid="bag-shopping">
      <button
        type="button"
        className="mp-row"
        onClick={shopping.requested ? shopping.onOpen : shopping.onRequest}
        data-testid={shopping.requested ? 'bag-shopping-open' : 'bag-shopping-request'}
      >
        <span className="mp-ic mp-dash__shopic">
          <Icon name="cart" size={18} />
        </span>
        <span className="mp-g">
          <span className="mp-t">{t(shopping.requested ? 'shopping.bagRequested' : 'shopping.bagRequest')}</span>
        </span>
        {mode === 'ios' && (
          <span className="mp-ch">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </span>
        )}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ hero */

function BagHead({ data, desktop }: BagViewProps) {
  const { t } = useTranslation('dashboard');
  const { bag, readiness } = data;
  const people = [
    readiness.people.adults > 0 ? t('household.adults', { count: readiness.people.adults }) : null,
    readiness.people.children > 0 ? t('household.children', { count: readiness.people.children }) : null,
  ].filter((x): x is string => x !== null);
  const line = [
    bag.keptIn ? t('bag.keptIn', { place: bag.keptIn }) : null,
    t('bag.forPeople', { people: formatList(people, 'and') }),
  ]
    .filter((x): x is string => x !== null)
    .join(' · ');
  return (
    <div className="mp-bag__head">
      <ImageSlot id="goBag" size="tile" decorative photo={BAG_PHOTO} />
      <span className="mp-g">
        <span className="mp-bag__name" data-testid="bag-name">
          {locationName(bag)}
        </span>
        <span className="mp-d" data-testid="bag-kept">
          {capitalise(line)}
        </span>
      </span>
      {desktop && (
        <button type="button" className="mp-btn mp-btn--tonal mp-bag__edit" data-testid="bag-edit" onClick={desktop.onEdit}>
          {t('bag.edit')}
        </button>
      )}
    </div>
  );
}

function Badges({ bag }: { bag: LiveBag }) {
  const { t } = useTranslation('common');
  return (
    <div className="mp-bag__badges" data-testid="bag-badges">
      <span className="mp-bag__type" data-testid="bag-type">
        <Icon name={bag.bagType === 'car' ? 'car' : 'house'} size={14} />
        {t(bag.bagType === 'car' ? 'bag.type.car' : 'bag.type.home')}
      </span>
      <span className="mp-badge mp-badge--plain" data-testid="bag-counted">
        {t(bag.countsTowardHome ? 'bag.counted' : 'bag.notCounted')}
      </span>
    </div>
  );
}

function Hero(props: BagViewProps) {
  const { t } = useTranslation('dashboard');
  const { bag, readiness } = props.data;
  const unit = readiness.unit;
  const covered = coverInUnit(readiness.coverHours, unit);
  const target = targetInUnit(readiness.targetHours, unit);
  return (
    <section className="mp-grp mp-dash__ready mp-bag__hero" aria-label={t('bag.a11y', { bag: locationName(bag) })} data-testid="bag-hero">
      <BagHead {...props} />
      <Badges bag={bag} />
      <div className="mp-dash__hl">
        <span className="mp-dash__eyebrow">{t('bag.readinessLabel')}</span>
        <span className="mp-dash__headline" data-testid="bag-headline">
          {unit === 'days' ? t('bag.headline.days', { days: covered }) : t('bag.headline.hours', { hours: covered })}
        </span>
        <span className="mp-dash__of" data-testid="bag-of-target">
          {unit === 'days' ? t('bag.ofTarget.days', { target }) : t('bag.ofTarget.hours', { target })}
        </span>
      </div>
      <Meter
        value={readiness.targetHours === 0 ? 0 : Math.min(1, (readiness.coverHours ?? 0) / readiness.targetHours)}
        label={unit === 'days' ? t('bag.meterA11y.days', { covered, target }) : t('bag.meterA11y.hours', { covered, target })}
      />
      <Limiting readiness={readiness} />
    </section>
  );
}

function resourceName(t: T, r: BagReadiness['limiting'][number]): string {
  if (typeof r === 'object') return t('resource.petFood', { type: r.petFood });
  return t(`resource.${r}`);
}

function Limiting({ readiness }: { readiness: BagReadiness }) {
  const { t } = useTranslation('dashboard');
  if (readiness.limiting.length === 0) return null;
  const names = readiness.limiting.map((r) => resourceName(t, r));
  const first = t('readiness.limiting.first', { names: capitalise(formatList(names, 'and')), count: names.length });
  let also = '';
  const only = readiness.limiting.length === 1 ? readiness.limiting[0] : undefined;
  if (only === 'water' || only === 'food') {
    const other = only === 'water' ? 'food' : 'water';
    const cover = readiness[other];
    if (cover.hours !== null) {
      const name = capitalise(resourceName(t, other));
      also =
        readiness.unit === 'days'
          ? t('bag.alsoLasts.days', { name, days: Math.floor(cover.hours / 24) })
          : t('bag.alsoLasts.hours', { name, hours: cover.hours });
    }
  }
  return (
    <p className="mp-dash__limiting" data-testid="bag-limiting">
      {joinSentences([first, also])}
    </p>
  );
}

/* ------------------------------------------------------------------ in this bag */

/** One resource of the bag, laid out like the home Coverage rows (photo tile, amount under the name). */
function CoverRow({
  photo,
  name,
  cover,
  unit,
  of,
  short,
  arith,
  testId,
  meterLabel,
}: {
  photo: IllustrationId;
  name: string;
  cover: HoursCover;
  unit: BagReadiness['unit'];
  of: string;
  short: string;
  arith: string;
  testId: string;
  meterLabel: string;
}) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="mp-cov" data-testid={testId}>
      <div className="mp-cov__head">
        <ImageSlot id={photo} size="tileS" photo decorative />
        <span className="mp-cov__txt">
          <span className="mp-cov__name">{name}</span>
          <span className="mp-num mp-cov__amount">{of}</span>
        </span>
        <span className="mp-num mp-cov__days">{rowValue(t, cover, unit)}</span>
      </div>
      <Meter value={cover.target === 0 ? 0 : Math.min(1, cover.stock / cover.target)} label={meterLabel} />
      <div className="mp-cap">
        <p className="mp-dash__d mp-num">{arith}</p>
        <span className="mp-num mp-cap__rest">{cover.met ? t('coverage.met') : short}</span>
      </div>
    </div>
  );
}

function InThisBag(props: BagViewProps) {
  const { t } = useTranslation('dashboard');
  const { data, onNavigate, paths } = props;
  const { bag, readiness, settings, pets } = data;
  const { water, food, weight } = readiness;
  const unit = readiness.unit;
  const dur = duration(t, readiness.targetHours);
  const petsIn = bag.includePets ? pets : [];

  const term = (item: string, amount: string) => t('bag.arith.term', { item, amount, duration: dur });
  const waterArith = t('bag.arith.total', {
    terms: waterTerms(readiness.people, petsIn, settings)
      .map((x) =>
        term(
          x.kind === 'pet' ? t(`pets.${x.petType}`, { count: x.count }) : t('arith.people', { count: x.count }),
          formatVolume(x.amount),
        ),
      )
      .join(' + '),
    total: formatVolume(water.target),
  });
  const foodArith = t('bag.arith.food', { perDay: formatNumber(food.perDay), duration: dur, total: formatNumber(food.target) });

  return (
    <>
      <h2 className="mp-sec">{t('bag.inThisBag')}</h2>
      <div className="mp-grp" data-testid="bag-in">
        <CoverRow
          photo="bottledWater"
          name={t('coverage.water')}
          cover={water}
          unit={unit}
          of={t('coverage.of', { stock: formatVolume(water.stock), target: formatVolume(water.target) })}
          short={t('coverage.short', { amount: formatVolume(water.short) })}
          arith={waterArith}
          testId="bag-water"
          meterLabel={t('coverage.waterA11y', {
            stock: formatNumber(water.stock / 1000, { maximumFractionDigits: 1 }),
            target: formatNumber(water.target / 1000, { maximumFractionDigits: 1 }),
          })}
        />
        <CoverRow
          photo="cans"
          name={t('coverage.food')}
          cover={food}
          unit={unit}
          of={t('coverage.ofKcal', { stock: formatNumber(food.stock), target: formatNumber(food.target) })}
          short={t('coverage.short', { amount: formatKcal(food.short) })}
          arith={foodArith}
          testId="bag-food"
          meterLabel={t('coverage.foodA11y', { stock: formatNumber(food.stock), target: formatNumber(food.target) })}
        />
        {readiness.petFood.map(({ petType, cover }) => (
          <CoverRow
            key={petType}
            photo="petFood"
            name={t('petFood.name', { type: petType })}
            cover={cover}
            unit={unit}
            of={t('bag.petFoodOf', { stock: formatMass(cover.stock), target: formatMass(cover.target) })}
            short={t('coverage.short', { amount: formatMass(cover.short) })}
            arith={t('bag.arith.total', {
              terms: term(t(`pets.${petType}`, { count: petCount(pets, petType) }), formatMass(Math.round(cover.perDay / Math.max(1, petCount(pets, petType))))),
              total: formatMass(cover.target),
            })}
            testId={`bag-petfood-${petType}`}
            meterLabel={t('coverage.petFoodA11y', { stock: formatMass(cover.stock), target: formatMass(cover.target) })}
          />
        ))}
        <div className="mp-cov" data-testid="bag-weight">
          <div className="mp-cov__head">
            <span className="mp-ic mp-bag__wic">
              <Icon name="weight" size={22} />
            </span>
            <span className="mp-cov__txt">
              <span className="mp-cov__name">{t('bag.weight.title')}</span>
            </span>
            <span className="mp-num mp-cov__days" data-testid="bag-weight-full">
              {t('bag.weight.full', { mass: formatWeight(weight.fullG) })}
            </span>
          </div>
          <p className="mp-dash__d mp-num" data-testid="bag-weight-packed">
            {t('bag.weight.sub', { mass: formatWeight(weight.packedG) })}
          </p>
          {weight.unknownProducts.length > 0 && (
            <a className="mp-bag__wl" href={paths.noWeight} data-testid="bag-weight-unknown" onClick={link(onNavigate, paths.noWeight)}>
              {t('bag.weight.unknown', { count: weight.unknownProducts.length })}
              <DashboardIcon name="chevron" size={16} />
            </a>
          )}
          {weight.suggestSplit && !data.splitDismissed && weight.perAdultG !== null && (
            <div className="mp-bag__adv" role="note" aria-label={t('bag.weight.a11y')} data-testid="bag-split">
              <DashboardIcon name="info" size={18} />
              <div className="mp-bag__adv-body">
                <p className="mp-num">{t('bag.weight.split', { mass: formatWeight(weight.perAdultG) })}</p>
                <a href={paths.newBag} data-testid="bag-split-add" onClick={link(onNavigate, paths.newBag)}>
                  {t('bag.weight.addBag')}
                </a>
              </div>
              <button type="button" aria-label={t('bag.weight.dismiss')} data-testid="bag-split-dismiss" onClick={props.onDismissSplit}>
                <DashboardIcon name="close" size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="mp-bag__foot mp-num" data-testid="bag-home-note">
        {bag.countsTowardHome
          ? t('bag.countsAtHome', { water: formatVolume(water.stock), kcal: formatKcal(food.stock) })
          : t('bag.notCountedAtHome', { bag: locationName(bag) })}
      </p>
    </>
  );
}

function petCount(pets: readonly Pet[], type: PetType): number {
  return pets.filter((p) => p.deletedAt === null && p.type === type).length;
}

/* ------------------------------------------------------------------ kit checklist */

const KIT_SHOWN = 3;

const kitIcon = (status: EssentialStatus): IconName => essentialIcon(status.item);

/**
 * The missing kit lines: the first three go straight into the add flow; "N more missing" and the
 * last row "Add from the kit list" open the essentials picker for this bag (add-essentials.md E 3
 * entry 4).
 */
function KitRows({ props, statuses, all }: { props: BagViewProps; statuses: EssentialStatus[]; all: boolean }) {
  const { t } = useTranslation('dashboard');
  const shown = all ? statuses : statuses.slice(0, KIT_SHOWN);
  const rest = all ? [] : statuses.slice(KIT_SHOWN);
  const picker = props.paths.picker;
  return (
    <>
      {shown.map((s) => {
        const each = s.item.perPerson > 0;
        const detail =
          s.have === 0
            ? t(each ? 'bag.kit.missingEach' : 'bag.kit.missing')
            : t(each ? 'bag.kit.partialEach' : 'bag.kit.partial', { have: formatNumber(s.have), needed: formatNumber(s.needed) });
        const to = props.paths.kitLine(s.item.id);
        return (
          <a key={s.item.id} className="mp-row" href={to} data-testid={`bag-kit-${s.item.id}`} onClick={link(props.onNavigate, to)}>
            <span className="mp-ic mp-bag__miss">
              <Icon name={kitIcon(s)} size={18} />
            </span>
            <span className="mp-g">
              <span className="mp-t">{props.essentialLabel(s.item.labelKey)}</span>
              <span className="mp-d">{detail}</span>
            </span>
            {props.mode === 'ios' && (
              <span className="mp-ch">
                <DashboardIcon name="chevron" />
              </span>
            )}
          </a>
        );
      })}
      {rest.length > 0 && (
        <a className="mp-row mp-bag__more" href={picker} data-testid="bag-kit-more" onClick={link(props.onNavigate, picker)}>
          <span className="mp-ic mp-bag__miss">
            <DashboardIcon name="checklist" size={18} />
          </span>
          <span className="mp-g">
            <span className="mp-t">{t('bag.kit.more', { count: rest.length })}</span>
            <span className="mp-d">{formatList(rest.map((s) => props.essentialLabel(s.item.labelKey)), 'enumeration')}</span>
          </span>
          {props.mode === 'ios' && (
            <span className="mp-ch">
              <DashboardIcon name="chevron" />
            </span>
          )}
        </a>
      )}
      <a className="mp-row mp-row--link mp-bag__fromlist" href={picker} data-testid="bag-kit-picker" onClick={link(props.onNavigate, picker)}>
        <DashboardIcon name="plus" size={20} />
        <span className="mp-t mp-t--strong mp-row__grow">{t('bag.kit.addFromList')}</span>
        {props.mode === 'ios' && (
          <span className="mp-ch">
            <DashboardIcon name="chevron" />
          </span>
        )}
      </a>
    </>
  );
}

function KitCard(props: BagViewProps) {
  const { t } = useTranslation('dashboard');
  const kit = props.data.readiness.kit;
  if (!kit) return null;
  const missing = kit.statuses.filter((s) => !s.met);
  const packed = kit.statuses.filter((s) => s.met).map((s) => props.essentialLabel(s.item.labelKey));
  return (
    <>
      <h2 className="mp-sec">
        <span>{t('bag.kit.title')}</span>
        <span className="mp-sec__count" data-testid="bag-kit-count">
          {t('bag.kit.count', { met: formatNumber(kit.met), total: formatNumber(kit.total) })}
        </span>
      </h2>
      {missing.length > 0 && (
        <div className="mp-grp" data-testid="bag-kit">
          <KitRows props={props} statuses={missing} all={false} />
        </div>
      )}
      <p className="mp-bag__foot" data-testid="bag-kit-packed">
        {missing.length === 0
          ? t('bag.kit.allPacked')
          : packed.length > 0
            ? t('bag.kit.packed', { items: formatList(packed, 'enumeration') })
            : t('bag.kit.nonePacked')}
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ expiring in this bag */

const BAG_EXPIRING_ROWS = 2;

function BagExpiring(props: BagViewProps) {
  const { t } = useTranslation('dashboard');
  const { data, onNavigate, paths, mode } = props;
  const rows = data.due.slice(0, BAG_EXPIRING_ROWS);
  return (
    <>
      <h2 className="mp-sec">{t('bag.expiring.title')}</h2>
      <div className="mp-grp" data-testid="bag-expiring">
        {rows.map((e) => {
          const to = inventoryItemPath(e.product.id);
          const detail = [
            formatQuantity(e.batch.quantity, e.product.unit, e.product.unitLabel),
            e.info.dueDate ? formatDate(e.info.dueDate) : '',
          ]
            .filter((x) => x !== '')
            .join(' · ');
          return (
            <a key={e.batch.id} className="mp-row mp-row--exp" href={to} data-testid="bag-expiring-row" onClick={link(onNavigate, to)}>
              <ExpiryBadge info={e.info} />
              <span className="mp-exp__name">{e.product.name}</span>
              <span className="mp-d mp-exp__detail mp-num">{detail}</span>
            </a>
          );
        })}
        <a className="mp-row mp-row--link" href={paths.inventory} data-testid="bag-see-all" onClick={link(onNavigate, paths.inventory)}>
          <span className="mp-t mp-row__grow">{t('bag.expiring.seeAll', { count: data.itemCount })}</span>
          {mode === 'ios' && (
            <span className="mp-ch">
              <DashboardIcon name="chevron" />
            </span>
          )}
        </a>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ empty bag (artboard 30) */

function EmptyBag(props: BagViewProps & { desk: boolean }) {
  const { t } = useTranslation('dashboard');
  const { data, onNavigate, paths, desk } = props;
  const { bag, readiness } = data;
  const [packing, setPacking] = useState(false);
  const unit = readiness.unit;
  const target = targetInUnit(readiness.targetHours, unit);
  const kit = readiness.kit;
  return (
    <>
      <Blk on={desk} name="bag-hero">
        <section className="mp-grp mp-dash__ready mp-bag__hero" aria-label={t('bag.a11y', { bag: locationName(bag) })} data-testid="bag-empty">
          <ImageSlot id="goBag" size="empty" decorative photo={BAG_PHOTO} />
          <BagHead {...props} />
          <Badges bag={bag} />
          <div className="mp-dash__hl">
            <span className="mp-dash__headline" data-testid="bag-headline">
              {t('bag.empty.title')}
            </span>
            <span className="mp-dash__of mp-num">{unit === 'days' ? t('bag.empty.sub.days', { target }) : t('bag.empty.sub.hours', { target })}</span>
          </div>
        </section>
      </Blk>
      <Blk on={desk} name="bag-in">
        <div className="mp-grp mp-dash__targets" data-testid="bag-empty-targets">
          <div className="mp-row mp-row--static">
            <span className="mp-ic">
              <Icon name="water" size={18} />
            </span>
            <span className="mp-t mp-t--strong mp-row__grow">{t('coverage.water')}</span>
            <span className="mp-v mp-num">{t('coverage.of', { stock: formatNumber(0), target: formatVolume(readiness.water.target) })}</span>
          </div>
          <div className="mp-row mp-row--static">
            <span className="mp-ic">
              <Icon name="tank" size={18} />
            </span>
            <span className="mp-t mp-t--strong mp-row__grow">{t('coverage.food')}</span>
            <span className="mp-v mp-num">{t('coverage.ofKcal', { stock: formatNumber(0), target: formatNumber(readiness.food.target) })}</span>
          </div>
          {kit && (
            <div className="mp-row mp-row--static">
              <span className="mp-ic">
                <DashboardIcon name="checklist" size={18} />
              </span>
              <span className="mp-t mp-t--strong mp-row__grow">{t('bag.kit.title')}</span>
              <span className="mp-v mp-num">{t('bag.kit.count', { met: formatNumber(kit.met), total: formatNumber(kit.total) })}</span>
            </div>
          )}
        </div>
        <div className="mp-dash__start">
          <a className="mp-btn" href={paths.scanInto} data-testid="bag-scan-into" onClick={link(onNavigate, paths.scanInto)}>
            <Icon name="scan" size={20} />
            {t('bag.empty.scanInto', { bag: locationName(bag) })}
          </a>
          <button type="button" className="mp-btn mp-btn--tonal" data-testid="bag-move" onClick={props.onMove}>
            <Icon name="moveIn" size={20} />
            {t('bag.empty.move')}
          </button>
          {kit && kit.statuses.some((s) => !s.met) && !packing && (
            <button type="button" className="mp-btn mp-btn--text" data-testid="bag-pack" onClick={() => setPacking(true)}>
              {t('bag.empty.pack')}
            </button>
          )}
        </div>
      </Blk>
      {packing && kit && (
        <Blk on={desk} name="bag-kit">
          <h2 className="mp-sec">
            <span>{t('bag.kit.title')}</span>
            <span className="mp-sec__count">{t('bag.kit.count', { met: formatNumber(kit.met), total: formatNumber(kit.total) })}</span>
          </h2>
          <div className="mp-grp" data-testid="bag-kit">
            <KitRows props={props} statuses={kit.statuses.filter((s) => !s.met)} all />
          </div>
        </Blk>
      )}
    </>
  );
}
