// SPDX-License-Identifier: GPL-3.0-only
// The check card (docs/design/label-check.md §3.2–§3.4; canvas artboards 47–50, 55): "Size of one"
// and "Energy" with where each number came from, the plausibility flag of each field with its
// one-tap fixes, inline editing, and the result line that feeds readiness. Used by the add flow's
// `chk` step and by the item screen's Details. It never saves by itself: every change goes to
// `onChange` with the reason, and the host decides (the add flow keeps it until Saved; the item
// screen writes at once).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  applyFix,
  computedKcal,
  draftFlags,
  parseEnergyInput,
  parseSizeInput,
  sizeOf,
  withValues,
  type CheckRole,
  type Fix,
  type FixEffect,
  type LabelField,
  type LabelFlag,
} from '../../../domain/labelCheck';
import { unitKcal } from '../../../domain/product';
import type { LabelDraft, NumberSource, Product, UnitSystem } from '../../../domain/types';
import { formatNumber, unitSymbol } from '../../../i18n/format';
import { kcalText, massText, unitName, volumeText } from '../../pages/item/format';
import './labelCheck.css';

export type CheckChange = 'edit' | 'fix';

export interface CheckCardProps {
  draft: LabelDraft;
  role: CheckRole;
  /** `add`: "Typed by you"; `item`: "Typed on this phone" and the sum on the result line. */
  mode: 'add' | 'item';
  system: UnitSystem;
  /** The counting unit, for "unusual for one bottle". */
  unit?: Pick<Product, 'unit' | 'unitLabel'>;
  onChange(draft: LabelDraft, reason: CheckChange): void;
  /** R7 "Move to Food". */
  onEffect?(effect: FixEffect): void;
  /** The "Read from label" entry under the card (§4.1, components/LabelCheck/ReadFromLabel). */
  readSlot?: ReactNode;
  /** Opens the inline edit of a field from outside ("Type it instead" of the reader); bump `seq`. */
  requestEdit?: { field: LabelField; seq: number } | null;
  disabled?: boolean;
}

type Tf = (key: string, options?: Record<string, unknown>) => string;

const pen = (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
  </svg>
);
const info = (size: number) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5M12 16h.1" />
  </svg>
);
const SOURCE_ICON: Record<NumberSource, ReactNode> = {
  off: (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
    </svg>
  ),
  user: (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.1M9.5 10h.1M13 10h.1M16.5 10h.1M7 14h10" />
    </svg>
  ),
  label: (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  preset: (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <path d="M9 5h10M9 12h10M9 19h10M4 5h.1M4 12h.1M4 19h.1" />
    </svg>
  ),
};

/** The source line: "From Open Food Facts", "Typed by you", "Typed on this phone"… */
export function sourceText(t: Tf, source: NumberSource, mode: 'add' | 'item'): string {
  if (source === 'user') return t(mode === 'item' ? 'chk.source.userDevice' : 'chk.source.user');
  return t(`chk.source.${source}`);
}

function sizeText(value: number, unit: 'g' | 'ml', system: UnitSystem): string {
  return unit === 'g' ? massText(value, system) : volumeText(value, system);
}

/** The words of one flag: title, body and the label of each fix (§3.4 table, §7 keys). */
export function flagTexts(
  t: Tf,
  flag: LabelFlag,
  ctx: { system: UnitSystem; unitWord: string },
): { title: string; body: string; fix: (fix: Fix) => string } {
  const p = flag.params;
  const size = (v: number | undefined, unit = p.unit ?? 'g') => (v === undefined ? '' : sizeText(v, unit, ctx.system));
  const kcal = (v: number | null | undefined) => (v === null || v === undefined ? '' : formatNumber(v));
  const basis = unitSymbol(p.basis ?? 'g');
  const values: Record<string, string> = {
    n: formatNumber(p.n ?? 0),
    each: size(p.each),
    total: size(p.total),
    a: size(p.a, 'g'),
    b: size(p.b, 'g'),
    kcalA: kcal(p.kcalA),
    kcalB: kcal(p.kcalB),
    value: formatNumber(p.value ?? 0),
    kcal: formatNumber(p.kcal ?? 0),
    computed: kcal(p.computed),
    kcalPerUnit: kcal(p.kcalPerUnit),
    kcalPer100: formatNumber(p.kcalPer100 ?? 0, { maximumFractionDigits: 1 }),
    size: size(p.size),
    mass: size(p.size, 'g'),
    volume: size(p.size, 'ml'),
    d: formatNumber(p.d ?? 0),
    basis,
    unit: ctx.unitWord,
    densityClass: p.densityClass ? t(`chk.class.${p.densityClass}`) : '',
  };
  const id = flag.id;
  const body =
    id === 'densityOutOfClass' ? t(p.high ? 'chk.flag.densityOutOfClass.bodyHigh' : 'chk.flag.densityOutOfClass.bodyLow', values) : t(`chk.flag.${id}.body`, values);
  const fix = (f: Fix): string => {
    switch (f.id) {
      case 'typeIt':
      case 'edit':
      case 'keep':
        return t(`chk.fixes.${f.id}`);
      case 'drained':
        return t(p.kcalB == null ? 'chk.flag.twoWeights.fixNoKcal' : 'chk.flag.twoWeights.fix', values);
      case 'net':
        return t(p.kcalA == null ? 'chk.flag.twoWeights.altNoKcal' : 'chk.flag.twoWeights.alt', values);
      case 'useVolume':
      case 'singles':
      case 'removeEnergy':
      case 'useKcal':
        return t(`chk.flag.${id}.fix`, values);
      case 'wholePacks':
      case 'moveToFood':
      case 'keepPerUnit':
        return t(`chk.flag.${id}.alt`, values);
      case 'useComputed':
        return t(`chk.flag.${id}.fix`, values);
      case 'usePerUnit':
        return t(`chk.flag.${id}.alt`, values);
    }
  };
  return { title: t(`chk.flag.${id}.title`, values), body, fix };
}

/** The result line (§3.2): what one unit counts as, or why it is not counted. */
function resultLine(t: Tf, draft: LabelDraft, role: CheckRole, system: UnitSystem, sum: boolean): { text: ReactNode; counted: boolean; label: string } {
  if (role === 'water') {
    if (draft.volumeMl === null) return { text: t('chk.result.none.water'), counted: false, label: t('chk.result.none.water') };
    const v = volumeText(draft.volumeMl, system);
    return { text: <Counts t={t} value={v} kind="volume" />, counted: true, label: t('chk.result.volume', { value: v }) };
  }
  if (role === 'petFood') {
    if (draft.massG === null) return { text: t('chk.result.none.petFood'), counted: false, label: t('chk.result.none.petFood') };
    const v = massText(draft.massG, system);
    return { text: <Counts t={t} value={v} kind="mass" />, counted: true, label: t('chk.result.mass', { value: v }) };
  }
  const kcal = unitKcal(draft);
  if (kcal === null) return { text: t('chk.result.none.food'), counted: false, label: t('chk.result.none.food') };
  const size = sizeOf(draft, role);
  const computed = computedKcal(draft, role);
  if (sum && draft.kcalPerUnit === null && draft.kcalPer100 !== null && size !== null && computed !== null) {
    const values = {
      per100: formatNumber(draft.kcalPer100, { maximumFractionDigits: 1 }),
      size: sizeText(size.value, size.unit, system),
      kcal: formatNumber(computed),
    };
    return {
      text: (
        <>
          <span>{t('chk.result.sumLead', values)}</span>
          <b>{kcalText(computed)}</b>
          <span>{t('chk.result.each')}</span>
        </>
      ),
      counted: true,
      label: t('chk.result.sumA11y', values),
    };
  }
  const v = kcalText(kcal);
  return { text: <Counts t={t} value={v} kind="kcal" />, counted: true, label: t('chk.result.kcal', { value: v }) };
}

function Counts({ t, value, kind }: { t: Tf; value: string; kind: 'kcal' | 'volume' | 'mass' }) {
  // "Counts as" · value · "each", with the value in bold (canvas artboard 47).
  const marker = '\u0000';
  const [before = '', after = ''] = t(`chk.result.${kind}`, { value: marker }).split(marker);
  return (
    <>
      {before.trim() && <span>{before.trim()}</span>}
      <b>{value}</b>
      {after.trim() && <span>{after.trim()}</span>}
    </>
  );
}

export function CheckCard(props: CheckCardProps) {
  const { draft, role, mode, system, onChange, onEffect, readSlot, disabled } = props;
  const { t: tt } = useTranslation('add');
  const t = tt as unknown as Tf;
  const [editing, setEditing] = useState<LabelField | null>(null);
  const requested = props.requestEdit ?? null;
  useEffect(() => {
    if (!requested) return;
    // Energy is a food row only; any other request edits the size.
    setEditing(requested.field === 'energy' && role !== 'food' ? 'size' : requested.field);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new request is a new `seq`
  }, [requested?.seq]);
  const flags = useMemo(() => draftFlags(draft, role), [draft, role]);
  const flagOf = (field: LabelField) => flags.find((f) => f.field === field) ?? null;
  const unitWord = props.unit ? unitName(props.unit, 1) : unitName({ unit: 'unit', unitLabel: null }, 1);

  // A newly raised flag is announced once (§8); focus does not move.
  const [announce, setAnnounce] = useState('');
  const seen = useRef<string>('');
  useEffect(() => {
    const ids = flags.map((f) => f.id).join();
    if (ids === seen.current) return;
    const fresh = flags.filter((f) => !seen.current.split(',').includes(f.id));
    seen.current = ids;
    if (fresh[0]) setAnnounce(flagTexts(t, fresh[0], { system, unitWord }).title);
  }, [flags, t, system, unitWord]);

  const size = sizeOf(draft, role);
  const sizeValue = size ? sizeText(size.value, size.unit, system) : null;
  // The figure as the label prints it: per 100 when known, else for the whole pack (§3.2).
  const energyValue =
    draft.kcalPer100 !== null
      ? t('chk.per100', {
          kcal: formatNumber(draft.kcalPer100, { maximumFractionDigits: 1 }),
          basis: unitSymbol(draft.kcalBasis ?? 'g'),
        })
      : draft.kcalPerUnit !== null
        ? t('chk.perPack', { kcal: formatNumber(draft.kcalPerUnit) })
        : null;
  const result = resultLine(t, draft, role, system, mode === 'item' || editing === 'energy');

  const fix = (flag: LabelFlag, f: Fix) => {
    const out = applyFix(draft, flag, f.id);
    if (out.effect.kind === 'edit') {
      setEditing(out.effect.field);
      return;
    }
    onChange(out.draft, 'fix');
    if (out.effect.kind !== 'none') onEffect?.(out.effect);
  };

  const row = (field: LabelField) => {
    const flag = flagOf(field);
    const label = field === 'size' ? t('chk.size') : t('chk.energy');
    const value = field === 'size' ? sizeValue : energyValue;
    const source = field === 'size' ? draft.sizeSource : draft.energySource;
    const listed =
      flag && field === 'size' && source === 'off' && draft.context.quantityText ? t('chk.source.listedAs', { text: draft.context.quantityText }) : null;
    const sourceLine = value !== null && source !== null ? [sourceText(t, source, mode), listed].filter(Boolean).join(' · ') : null;
    if (editing === field) {
      return (
        <InlineEdit
          key={field}
          field={field}
          draft={draft}
          role={role}
          system={system}
          onCancel={() => setEditing(null)}
          onDone={(next) => {
            setEditing(null);
            if (next) onChange(next, 'edit');
          }}
        />
      );
    }
    const name = t('chk.edit.a11y', {
      field: label,
      value: value ?? t('chk.notSet'),
      source: sourceLine ?? '',
    });
    return (
      <div key={field} className="mp-chk__field">
        <button
          type="button"
          className="mp-chk__row"
          onClick={() => setEditing(field)}
          disabled={disabled}
          aria-label={flag ? `${name} ${t('chk.flag.a11y')}` : name}
          data-testid={field === 'size' ? 'chk-size' : 'energy-row'}
        >
          <span className="mp-chk__g">
            <span className="mp-chk__l">
              {label}
              {flag && (
                <span className="mp-chk__badge">
                  {info(13)}
                  {t('chk.flag.badge')}
                </span>
              )}
            </span>
            <span className={`mp-chk__v${value === null ? ' mp-chk__v--none' : ''}`}>{value ?? t('chk.notSet')}</span>
            {sourceLine && (
              <span className="mp-chk__src">
                {source && SOURCE_ICON[source]}
                <span>{sourceLine}</span>
              </span>
            )}
          </span>
          <span className="mp-chk__pen">{pen}</span>
        </button>
        {flag && <FlagPanel flag={flag} system={system} unitWord={unitWord} onFix={(f) => fix(flag, f)} disabled={disabled} />}
      </div>
    );
  };

  return (
    <section className="mp-chk" aria-label={t('chk.card.a11y')} data-testid="check-card">
      {row('size')}
      {role === 'food' && row('energy')}
      <div className={`mp-chk__sum${result.counted ? '' : ' mp-chk__sum--na'}`}>
        <span aria-hidden="true" className="mp-chk__sum-text">
          {result.text}
        </span>
        <span className="mp-chk__sr" data-testid="chk-result">
          {result.label}
        </span>
      </div>
      {readSlot ?? null}
      <p className="mp-chk__sr" aria-live="polite" data-testid="chk-live">
        {announce}
      </p>
    </section>
  );
}

function FlagPanel({
  flag,
  system,
  unitWord,
  onFix,
  disabled,
}: {
  flag: LabelFlag;
  system: UnitSystem;
  unitWord: string;
  onFix(fix: Fix): void;
  disabled?: boolean;
}) {
  const { t: tt } = useTranslation('add');
  const t = tt as unknown as Tf;
  const id = useId();
  const texts = flagTexts(t, flag, { system, unitWord });
  return (
    <div className="mp-chk__flag" role="group" aria-labelledby={id} data-testid={`chk-flag-${flag.id}`}>
      <span className="mp-chk__flag-title" id={id}>
        {info(16)}
        {texts.title}
      </span>
      <p>{texts.body}</p>
      <div className="mp-chk__fixes">
        {flag.fixes.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`mp-chk__fix${f.primary ? '' : ' mp-chk__fix--alt'}`}
            onClick={() => onFix(f)}
            disabled={disabled}
            data-testid={`chk-fix-${f.id}`}
          >
            {texts.fix(f)}
          </button>
        ))}
      </div>
    </div>
  );
}

function shownUnit(draft: LabelDraft, role: CheckRole): 'g' | 'kg' | 'ml' | 'L' | null {
  const s = sizeOf(draft, role);
  if (!s) return null;
  if (s.unit === 'g') return s.value >= 1000 ? 'kg' : 'g';
  return s.value >= 1000 ? 'L' : 'ml';
}

function sizeInput(draft: LabelDraft, role: CheckRole): string {
  const s = sizeOf(draft, role);
  if (!s) return '';
  const unit = shownUnit(draft, role);
  const big = unit === 'kg' || unit === 'L';
  const n = big ? s.value / 1000 : s.value;
  return `${formatNumber(n, { maximumFractionDigits: 3, useGrouping: false })} ${unitSymbol(unit === 'L' ? 'L' : (unit ?? 'g'))}`;
}

/** §3.3: the row expands in place; Done (and Return) closes it and sets the source to `user`. */
function InlineEdit({
  field,
  draft,
  role,
  system,
  onDone,
  onCancel,
}: {
  field: LabelField;
  draft: LabelDraft;
  role: CheckRole;
  system: UnitSystem;
  onDone(next: LabelDraft | null): void;
  onCancel(): void;
}) {
  const { t: tt } = useTranslation('add');
  const t = tt as unknown as Tf;
  const id = useId();
  const size = sizeOf(draft, role);
  const basis = draft.kcalBasis ?? (size?.unit === 'ml' ? 'ml' : 'g');
  const [mode, setMode] = useState<'per100' | 'pack'>(draft.kcalPerUnit !== null && draft.kcalPer100 === null ? 'pack' : 'per100');
  const [text, setText] = useState(() =>
    field === 'size'
      ? sizeInput(draft, role)
      : draft.kcalPerUnit !== null && draft.kcalPer100 === null
        ? formatNumber(draft.kcalPerUnit, { useGrouping: false })
        : draft.kcalPer100 !== null
          ? formatNumber(draft.kcalPer100, { maximumFractionDigits: 1, useGrouping: false })
          : '',
  );
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const typed = parseEnergyInput(text);
  const preview =
    field === 'energy' && mode === 'per100' && typed !== null && size !== null
      ? t('chk.result.sum', {
          per100: formatNumber(typed, { maximumFractionDigits: 1 }),
          size: sizeText(size.value, size.unit, system),
          kcal: formatNumber(Math.round((typed * size.value) / 100)),
        })
      : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === '') {
      onDone(
        field === 'size'
          ? withValues(draft, { massG: null, volumeMl: null })
          : withValues(draft, { kcalPer100: null, kcalBasis: null, kcalPerUnit: null }),
      );
      return;
    }
    if (field === 'size') {
      const parsed = parseSizeInput(text, role, shownUnit(draft, role));
      if (!parsed) {
        setError(t('chk.edit.errorSize'));
        return;
      }
      // Food keeps one size: the energy basis follows the unit typed.
      const basisNext = draft.kcalPer100 === null ? draft.kcalBasis : parsed.volumeMl !== null ? 'ml' : 'g';
      onDone(withValues(draft, { ...parsed, kcalBasis: basisNext }, 'user'));
      return;
    }
    if (typed === null) {
      setError(t('chk.edit.errorEnergy'));
      return;
    }
    onDone(
      mode === 'per100'
        ? withValues(draft, { kcalPer100: Math.round(typed * 10) / 10, kcalBasis: basis, kcalPerUnit: null }, 'user')
        : withValues(draft, { kcalPerUnit: Math.round(typed), kcalPer100: null, kcalBasis: null }, 'user'),
    );
  };

  return (
    <form className="mp-chk__edit" onSubmit={submit} noValidate data-testid={`chk-edit-${field}`}>
      <label className="mp-chk__l mp-chk__edit-label" htmlFor={id}>
        {field === 'size' ? t('chk.size') : t('chk.edit.energyLabel')}
      </label>
      {field === 'energy' && (
        <div className="mp-chk__seg" role="group" aria-label={t('chk.edit.basisA11y')}>
          {(['per100', 'pack'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? 'on' : undefined}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              data-testid={`chk-mode-${m}`}
            >
              {m === 'per100' ? t('chk.edit.per100', { basis: unitSymbol(basis) }) : t('chk.edit.wholePack')}
            </button>
          ))}
        </div>
      )}
      <div className="mp-chk__input">
        <input
          ref={input}
          id={id}
          type="text"
          inputMode={field === 'size' ? 'text' : 'decimal'}
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onCancel();
            }
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-foot`}
          data-testid={`chk-input-${field}`}
        />
        {field === 'energy' && (
          <span>{mode === 'per100' ? t('chk.edit.unitPer100', { basis: unitSymbol(basis) }) : t('chk.edit.unitPack')}</span>
        )}
      </div>
      {error && (
        <p className="mp-chk__error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <p className="mp-chk__preview" aria-live="polite">
          {preview}
        </p>
      )}
      <p className="mp-chk__foot" id={`${id}-foot`}>
        {field === 'size' ? t('chk.edit.sizeFoot') : t('chk.edit.foot')}
      </p>
      <button type="submit" className="mp-chk__done" data-testid={`chk-done-${field}`}>
        {t('chk.edit.done')}
      </button>
    </form>
  );
}

/** "1.5 L" / "400 g" of a draft, for the found sheet; `null` without a size. */
export function draftSizeText(draft: LabelDraft, role: CheckRole, system: UnitSystem): string | null {
  const s = sizeOf(draft, role);
  return s ? sizeText(s.value, s.unit, system) : null;
}
