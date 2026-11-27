// SPDX-License-Identifier: GPL-3.0-only
// The question steps of the add flow, one component each (docs/architecture.md 9.4; artboards Add-2
// Name, Add-3 Category, Add-4 Expiry, Add-5 Quantity, Add-6 Location, and the prototype). A tap that
// answers dispatches the event and the reducer advances; only Name and Quantity have a button.
import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CONTAINER_SIZES_ML,
  canAddAnotherDate,
  clampPagerYear,
  fillDateRows,
  highlightedLocation,
  packChips,
  pagerStartYear,
  quickRows,
} from '../../../domain/addFlow';
import { daysInMonth } from '../../../domain/dates';
import type {
  AddEvent,
  AddFlowState,
  Category,
  Id,
  IllustrationId,
  LocalDate,
  Location,
} from '../../../domain/types';
import { formatDate, formatDays, formatMonth, formatVolume, unitSymbol } from '../../../i18n/format';
import { categoryName, locationName } from '../item/format';
import { litres } from './format';
import { bagTargetText } from '../../components/bagText';
import { Icon, type IconName } from '../../components/Icon';
import { ImageSlot } from '../../illustrations/ImageSlot';

type Send = Dispatch<AddEvent>;

const pad = (n: number) => String(n).padStart(2, '0');
const MAX_QUANTITY = 99999;

export function Question({ title, hint, htmlFor }: { title: string; hint?: string; htmlFor?: string }) {
  return (
    <>
      <h1 className="mp-add__q" tabIndex={-1}>{htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}</h1>
      {hint && <p className="mp-add__qh">{hint}</p>}
    </>
  );
}

/* ------------------------------------------------------------------ name */

/** add-essentials.md E 7.1 (artboard 83): what the first step shows for a checklist line. */
export interface EssentialCard {
  label: string;
  /** "On your essentials checklist · need 1, have 0". */
  text: string;
  illustrationId: IllustrationId | null;
  icon: IconName;
  /** "Scan its barcode instead". */
  onScan?: () => void;
  /** "Link an item I have", when something can be linked. */
  onLink?: () => void;
}

export function NameStep({ state, send, essential }: { state: AddFlowState; send: Send; essential?: EssentialCard | undefined }) {
  const { t } = useTranslation('add');
  const { t: te } = useTranslation('essentials');
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  // The line's label is filled in and selected: typing replaces it, Continue keeps it.
  useEffect(() => {
    if (essential) input.current?.select();
    // Only when the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const water = state.kind === 'water';
  const sizeDefault = (ml: number) => t('water.defaultName', { size: litres(ml) });
  const preset = (CONTAINER_SIZES_ML as readonly number[]).includes(state.containerMl);
  const [other, setOther] = useState(!preset);
  const [otherText, setOtherText] = useState(preset ? '15' : litres(state.containerMl));

  const pick = (ml: number) => send({ type: 'setContainerMl', ml, defaultName: sizeDefault(ml) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send({ type: 'next' });
  };
  return (
    <form onSubmit={submit} noValidate>
      {essential && (
        <div className="mp-add__ecard" data-testid="essential-card">
          {essential.illustrationId ? (
            <ImageSlot id={essential.illustrationId} size="tile" decorative photo />
          ) : (
            <span className="mp-add__eicon" aria-hidden="true">
              <Icon name={essential.icon} size={34} />
            </span>
          )}
          <span className="mp-add__g">
            <span className="mp-add__t mp-add__t--strong">{essential.label}</span>
            <span className="mp-add__d mp-add__num">{essential.text}</span>
          </span>
        </div>
      )}
      <Question
        title={essential ? t('essential.name.q') : t('name.title')}
        hint={essential ? t('essential.name.hint') : t('name.hint')}
        htmlFor={id}
      />
      <div className="mp-add__field">
        <input
          ref={input}
          id={id}
          type="text"
          value={state.name}
          onChange={(e) => send({ type: 'setName', name: e.target.value })}
          autoComplete="off"
          autoFocus
          placeholder={t('name.placeholder')}
          data-testid="add-name"
        />
      </div>
      {water && (
        <>
          <p className="mp-add__qh mp-add__qh--tight">{t('name.size')}</p>
          <div className="mp-add__chips" role="group" aria-label={t('name.sizes')}>
            {CONTAINER_SIZES_ML.map((ml) => (
              <button
                key={ml}
                type="button"
                className={`mp-add__chip${!other && state.containerMl === ml ? ' on' : ''}`}
                aria-pressed={!other && state.containerMl === ml}
                onClick={() => {
                  setOther(false);
                  pick(ml);
                }}
              >
                <span>{litres(ml)} {unitSymbol('L')}</span>
              </button>
            ))}
            <button
              type="button"
              className={`mp-add__chip${other ? ' on' : ''}`}
              aria-pressed={other}
              onClick={() => {
                setOther(true);
                const ml = Math.round(Number(otherText.replace(',', '.')) * 1000);
                if (ml > 0) pick(ml);
              }}
              data-testid="size-other"
            >
              <span>{t('name.other')}</span>
            </button>
          </div>
          {other && (
            <div className="mp-add__field mp-add__field--small">
              <input
                type="text"
                inputMode="decimal"
                value={otherText}
                aria-label={t('name.otherLabel')}
                onChange={(e) => {
                  setOtherText(e.target.value);
                  const ml = Math.round(Number(e.target.value.replace(',', '.')) * 1000);
                  if (ml > 0 && ml <= 1_000_000) pick(ml);
                }}
                data-testid="size-other-input"
              />
            </div>
          )}
        </>
      )}
      <div className="mp-add__actions">
        <button
          type="submit"
          className="mp-add__btn"
          disabled={state.name.trim() === ''}
          data-testid="add-continue"
        >
          {t('name.continue')}
        </button>
        {essential?.onScan && (
          <button type="button" className="mp-add__btn mp-add__btn--tonal" onClick={essential.onScan} data-testid="essential-scan">
            <ScanGlyph />
            {t('essential.scan')}
          </button>
        )}
        {essential?.onLink && (
          <button type="button" className="mp-add__btn mp-add__btn--text" onClick={essential.onLink} data-testid="essential-link">
            <LinkGlyph />
            {te('more.link')}
          </button>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ category */

export function CategoryStep({
  state,
  send,
  categories,
}: {
  state: AddFlowState;
  send: Send;
  categories: readonly Category[];
}) {
  const { t } = useTranslation('add');
  return (
    <>
      <Question title={t('cat.title')} hint={t('cat.hint')} />
      <div className="mp-add__opts">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`mp-add__opt${state.categoryId === c.id ? ' on' : ''}`}
            onClick={() => send({ type: 'pickCategory', categoryId: c.id, role: c.role })}
            data-testid={`cat-${c.id}`}
          >
            {categoryName(c)}
          </button>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ expiry */

const monthLabel = (year: number, month: number) =>
  formatMonth(`${year}-${pad(month)}`).replace(/\s*\d{4}$/, '');

export function ExpiryStep({
  state,
  send,
  today,
}: {
  state: AddFlowState;
  send: Send;
  today: LocalDate;
}) {
  const { t } = useTranslation('add');
  const [year, setYear] = useState(() => pagerStartYear(today));
  const quick = quickRows(today);
  return (
    <>
      <Question
        title={state.lines.length > 0 ? t('exp.titleOthers') : t('exp.title')}
        hint={state.exact ? t('exp.hintExact') : t('exp.hint')}
      />
      <div className="mp-add__quick">
        {quick.map((q) => (
          <button
            key={q.id}
            type="button"
            className="mp-add__qk"
            onClick={() => send({ type: 'pickMonth', month: q.month, quick: true })}
            data-testid={`quick-${q.id}`}
          >
            {t(`exp.${q.id}`)}
            <small>{formatMonth(q.month)}</small>
          </button>
        ))}
      </div>
      <div className="mp-add__pager">
        <button
          type="button"
          className="mp-add__yb"
          aria-label={t('exp.yearPrev')}
          onClick={() => setYear((y) => clampPagerYear(y - 1, today))}
        >
          <Chevron dir="left" />
        </button>
        <span className="mp-add__year" data-testid="year">
          {year}
        </span>
        <button
          type="button"
          className="mp-add__yb"
          aria-label={t('exp.yearNext')}
          onClick={() => setYear((y) => y + 1)}
        >
          <Chevron dir="right" />
        </button>
      </div>
      <div className="mp-add__grid mp-add__grid--4">
        {Array.from({ length: 12 }, (_, i) => (
          <button
            key={i}
            type="button"
            className="mp-add__mo"
            onClick={() => send({ type: 'pickMonth', month: `${year}-${pad(i + 1)}` })}
            data-testid={`month-${pad(i + 1)}`}
          >
            {monthLabel(year, i + 1)}
          </button>
        ))}
      </div>
      <div className="mp-add__two">
        <button
          type="button"
          className="mp-add__opt mp-add__opt--center"
          onClick={() => send({ type: 'pickNoExpiry' })}
          data-testid="no-expiry"
        >
          {t('exp.none')}
        </button>
        <button
          type="button"
          className={`mp-add__opt mp-add__opt--center${state.exact ? ' on' : ''}`}
          aria-pressed={state.exact}
          onClick={() => send({ type: 'toggleExact' })}
          data-testid="exact-toggle"
        >
          {t('exp.exact')}
        </button>
      </div>
    </>
  );
}

export function DayStep({ state, send }: { state: AddFlowState; send: Send }) {
  const { t } = useTranslation('add');
  const month = state.pendingMonth ?? '';
  const [y, m] = month.split('-').map(Number) as [number, number];
  const count = y && m ? daysInMonth(y, m) : 0;
  return (
    <>
      <Question title={t('day.title')} hint={t('day.hint', { month: formatMonth(month) })} />
      <div className="mp-add__grid mp-add__grid--7">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            className="mp-add__mo mp-add__mo--day"
            onClick={() => send({ type: 'pickDay', day: i + 1 })}
            data-testid={`day-${i + 1}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </>
  );
}

export function FillStep({
  send,
  today,
  rotationMonths,
  others = false,
}: {
  send: Send;
  today: LocalDate;
  rotationMonths: number;
  /** label-check.md §6.1 rule 5: the next fill date of an add with several. */
  others?: boolean;
}) {
  const { t } = useTranslation('add');
  const [another, setAnother] = useState(false);
  const dateId = useId();
  return (
    <>
      <Question title={others ? t('fill.titleOthers') : t('fill.title')} hint={t('fill.hint', { months: rotationMonths })} />
      <div className="mp-add__opts">
        {fillDateRows(today, rotationMonths).map((row) => (
          <button
            key={row.id}
            type="button"
            className="mp-add__opt"
            onClick={() => send({ type: 'pickFillDate', date: row.date })}
            data-testid={`fill-${row.id}`}
          >
            <span className="mp-add__g">
              <span>{t('fill.row', { label: t(`fill.${row.id}`), date: formatDate(row.date) })}</span>
              <span className="mp-add__d mp-add__num">
                {t('fill.refillBy', { date: formatDate(row.refillBy) })}
              </span>
            </span>
          </button>
        ))}
        <button
          type="button"
          className={`mp-add__opt${another ? ' on' : ''}`}
          aria-expanded={another}
          onClick={() => setAnother((v) => !v)}
          data-testid="fill-another"
        >
          {t('fill.another')}
        </button>
        {another && (
          <div className="mp-add__date">
            <label htmlFor={dateId}>{t('fill.anotherLabel')}</label>
            <input
              id={dateId}
              type="date"
              max={today}
              onChange={(e) => {
                if (e.target.value) send({ type: 'pickFillDate', date: e.target.value });
              }}
              data-testid="fill-date-input"
            />
          </div>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ quantity */

/** How the quantity step names a date and an amount of an add with several dates (§6.1). */
export interface LineTexts {
  /** "Mar 2028", "Filled 24 Nov". */
  date(expiry: NonNullable<AddFlowState['expiry']>): string;
  /** The date alone: "Mar 2028", "24 Nov". */
  dateOnly(expiry: NonNullable<AddFlowState['expiry']>): string;
  /** "4 tins". */
  quantity(n: number): string;
}

export function QuantityStep({
  state,
  send,
  unitText,
  helper,
  lineTexts,
  essential,
}: {
  state: AddFlowState;
  send: Send;
  /** The unit under the number, already plural ("bottles"). */
  unitText: string;
  /** The line under the shortcuts (cover hint). */
  helper: string;
  lineTexts: LineTexts;
  /**
   * add-essentials.md E 7.3: an add for a checklist line. `hint` replaces the question's hint ("You
   * need 1."), `line` is the live "Change of clothes: 1 → 3 of 3" under the stepper; no pack chips.
   */
  essential?: { hint: string | null; line: string | null } | undefined;
}) {
  const { t } = useTranslation('add');
  const water = state.kind === 'water';
  const set = (n: number) => send({ type: 'setQuantity', quantity: Math.min(MAX_QUANTITY, n) });
  const several = state.lines.length > 0 && state.expiry !== null;
  const currentDate = state.expiry ? lineTexts.date(state.expiry) : '';
  const total = state.lines.reduce((n, l) => n + l.quantity, 0) + state.quantity;
  const dates = state.lines.length + 1;
  const addAnother = canAddAnotherDate(state) && (
    <button
      type="button"
      className={several ? 'mp-add__row mp-add__row--button mp-add__row--add' : 'mp-add__tx mp-add__tx--quiet mp-add__add-date'}
      onClick={() => send({ type: 'addAnotherDate' })}
      data-testid="qty-add-date"
    >
      {several && (
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M12 5v14M5 12h14" />
        </svg>
      )}
      <span>{water ? t('qty.addFillDate') : t('qty.addDate')}</span>
    </button>
  );
  const title = several
    ? water
      ? t('qty.titleForFilled', { date: state.expiry ? lineTexts.dateOnly(state.expiry) : '' })
      : t('qty.titleFor', { date: currentDate })
    : water
      ? t('qty.titleWater')
      : t('qty.title');
  return (
    <>
      <Question title={title} hint={several ? t('qty.hintFor') : (essential?.hint ?? t('qty.hint'))} />
      <div className="mp-add__stepper" role="group" aria-label={t('qty.value')}>
        <button
          type="button"
          className="mp-add__bs"
          aria-label={t('qty.fewer')}
          disabled={state.quantity <= 1}
          onClick={() => set(state.quantity - 1)}
          data-testid="qty-minus"
        >
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24">
            <path d="M5 12h14" />
          </svg>
        </button>
        <div className="mp-add__qv">
          <output className="mp-add__qn" aria-live="polite" data-testid="qty-value">
            {state.quantity}
          </output>
          <span className="mp-add__qu">{unitText}</span>
        </div>
        <button
          type="button"
          className="mp-add__bs"
          aria-label={t('qty.more')}
          onClick={() => set(state.quantity + 1)}
          data-testid="qty-plus"
        >
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
      <div className="mp-add__chips mp-add__chips--center" role="group" aria-label={t('qty.packs')}>
        {packChips(state.kind, state.label?.packCount ?? null, essential !== undefined).map((n) => (
          <button
            key={n}
            type="button"
            className={`mp-add__chip${state.quantity === n ? ' on' : ''}`}
            onClick={() => set(n)}
            data-testid={`pack-${n}`}
          >
            <span>{n}</span>
          </button>
        ))}
      </div>
      {essential?.line ? (
        <p className="mp-add__eline mp-add__num" aria-live="polite" data-testid="essential-qty-line">
          {essential.line}
        </p>
      ) : (
        <p className="mp-add__helper" data-testid="qty-helper">
          {helper}
        </p>
      )}
      {several && (
        <>
          <h2 className="mp-add__sec">
            <span>{t('qty.thisAdd')}</span>
            <span className="mp-add__num" data-testid="this-add-total">
              {t('qty.thisAddTotal', { quantity: lineTexts.quantity(total), count: dates })}
            </span>
          </h2>
          <div className="mp-add__group mp-add__group--flush" data-testid="this-add">
            {state.lines.map((line, index) => (
              <button
                key={index}
                type="button"
                className="mp-add__row mp-add__row--button mp-add__row--line"
                onClick={() => send({ type: 'editLine', index })}
                aria-label={t('qty.line.a11y', { date: lineTexts.date(line.expiry), quantity: lineTexts.quantity(line.quantity) })}
                data-testid="this-add-line"
              >
                <span className="mp-add__t mp-add__num mp-add__grow">{lineTexts.date(line.expiry)}</span>
                <span className="mp-add__v mp-add__num">{lineTexts.quantity(line.quantity)}</span>
              </button>
            ))}
            <div className="mp-add__row mp-add__row--line mp-add__row--current" aria-current="step">
              <span className="mp-add__t mp-add__t--strong mp-add__num mp-add__grow">{currentDate}</span>
              <span className="mp-add__v mp-add__v--strong mp-add__num">{lineTexts.quantity(state.quantity)}</span>
              <button
                type="button"
                className="mp-add__tx mp-add__tx--danger"
                onClick={() => send({ type: 'removeLine' })}
                aria-label={t('qty.removeDate.a11y', { date: currentDate })}
                data-testid="this-add-remove"
              >
                {t('qty.removeDate.label')}
              </button>
            </div>
            {addAnother}
          </div>
        </>
      )}
      <div className="mp-add__actions">
        <button
          type="button"
          className="mp-add__btn"
          onClick={() => send({ type: 'confirmQuantity' })}
          data-testid="qty-done"
        >
          {several ? t('qty.doneTotal', { quantity: lineTexts.quantity(total) }) : t('qty.done')}
        </button>
        {!several && addAnother}
      </div>
    </>
  );
}

/** The helper under the quantity (section 9.4 detail 5). */
export function useQuantityHelper(args: {
  state: AddFlowState;
  quantityText: string;
  volumeMl: number | null;
  perDayMl: number;
}): string {
  const { t } = useTranslation('add');
  const { state, quantityText, volumeMl, perDayMl } = args;
  const days = (ml: number) => formatDays(Math.floor((ml * 10) / perDayMl) / 10);
  if (state.kind === 'water' && perDayMl > 0) {
    const total = state.quantity * state.containerMl;
    return t('qty.helper.water', {
      count: state.quantity,
      size: litres(state.containerMl),
      total: litres(total),
      days: days(total),
    });
  }
  if (state.kind !== 'water' && volumeMl !== null && perDayMl > 0) {
    const total = state.quantity * volumeMl;
    return t('qty.helper.volume', {
      quantity: quantityText,
      total: formatVolume(total),
      days: days(total),
    });
  }
  return t('qty.helper.default');
}

/* ------------------------------------------------------------------ location */

export function LocationStep({
  state,
  send,
  locations,
  lastUsedLocationId,
  onCreate,
}: {
  state: AddFlowState;
  send: Send;
  locations: readonly Location[];
  lastUsedLocationId: Id | null;
  /** Creates a location from a name and resolves with it. */
  onCreate: (name: string) => Promise<Location | null>;
}) {
  const { t } = useTranslation('add');
  const { t: tc } = useTranslation('common');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const highlighted = highlightedLocation(state, lastUsedLocationId);
  const nameId = useId();

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') return;
    const location = await onCreate(name.trim());
    if (location) send({ type: 'pickLocation', locationId: location.id });
  };
  return (
    <>
      <Question title={t('loc.title')} hint={t('loc.hint')} />
      <div className="mp-add__opts">
        {/* Go-bag G 8.5 rule 1: bags after the home locations, with the bag icon and "Bag · 72 h". */}
        {[...locations.filter((l) => !l.isBag), ...locations.filter((l) => l.isBag)].map((l) => {
          const tag =
            state.locationId === null && l.id === lastUsedLocationId
              ? t('loc.lastUsed')
              : state.kind === 'known' && l.id === state.usualLocationId
                ? t('loc.usual')
                : '';
          const bagTag = l.isBag ? t('loc.bagTag', { target: bagTargetText(l.targetHours, tc as never) }) : '';
          const tags = [bagTag, tag].filter((x) => x !== '').join(' · ');
          return (
            <button
              key={l.id}
              type="button"
              className={`mp-add__opt${highlighted === l.id ? ' on' : ''}${l.isBag ? ' mp-add__opt--bag' : ''}`}
              onClick={() => send({ type: 'pickLocation', locationId: l.id })}
              data-testid={`loc-${l.id}`}
            >
              {l.isBag && <Icon name="bag" size={18} />}
              <span className="mp-add__opt-name">{locationName(l)}</span>
              {tags && <span className="mp-add__v">{tags}</span>}
            </button>
          );
        })}
        {creating ? (
          <form className="mp-add__new" onSubmit={(e) => void create(e)}>
            <label htmlFor={nameId}>{t('loc.newLabel')}</label>
            <div className="mp-add__new-row">
              <input
                id={nameId}
                type="text"
                value={name}
                maxLength={40}
                autoFocus
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
                data-testid="new-location-name"
              />
              <button type="submit" className="mp-add__btn mp-add__btn--small" disabled={name.trim() === ''}>
                {t('loc.newAdd')}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="mp-add__opt"
            onClick={() => setCreating(true)}
            data-testid="new-location"
          >
            {t('loc.new')}
          </button>
        )}
      </div>
    </>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
      <path d={dir === 'left' ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
    </svg>
  );
}

function ScanGlyph() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M11 8v8M14 8v8M16.5 8v8" />
    </svg>
  );
}

function LinkGlyph() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}
