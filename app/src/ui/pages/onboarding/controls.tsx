// SPDX-License-Identifier: GPL-3.0-only
// Small controls of the onboarding artboards, reused by the Settings editors (§11.5): the − / + stepper,
// the segmented control, and a text field that commits on blur.
import { useId, useRef, useState } from 'react';
import { useOptionalServices } from '../../hooks/useServices';
import { MinusGlyph, PlusGlyph } from './icons';

/** Runs async steps one after another, so two quick taps on a stepper count as two steps. */
export function useSerial(): (step: () => Promise<void>) => void {
  const tail = useRef<Promise<void>>(Promise.resolve());
  return (step) => {
    tail.current = tail.current.then(step).catch(() => undefined);
  };
}

export function NumberStepper({
  label,
  display,
  lessLabel,
  moreLabel,
  onLess,
  onMore,
  lessDisabled = false,
  moreDisabled = false,
  wide = false,
  testId,
}: {
  /** Accessible name of the group. */
  label: string;
  display: string;
  lessLabel: string;
  moreLabel: string;
  onLess: () => void;
  onMore: () => void;
  lessDisabled?: boolean;
  moreDisabled?: boolean;
  wide?: boolean;
  testId?: string;
}) {
  // The haptics map (docs/architecture.md 10.8.3): `selection` on steppers.
  const platform = useOptionalServices()?.platform;
  const tap = (action: () => void) => () => {
    platform?.haptic('selection');
    action();
  };
  return (
    <div className="mp-onb-stp" role="group" aria-label={label} data-testid={testId}>
      <button type="button" aria-label={lessLabel} disabled={lessDisabled} onClick={tap(onLess)}>
        <MinusGlyph />
      </button>
      <output className={wide ? 'mp-onb-stp__out mp-onb-stp__out--wide' : 'mp-onb-stp__out'}>
        {display}
      </output>
      <button type="button" aria-label={moreLabel} disabled={moreDisabled} onClick={tap(onMore)}>
        <PlusGlyph />
      </button>
    </div>
  );
}

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  /** Spoken name when it differs from the visible label (it must contain the label). */
  ariaLabel?: string;
}

export function Segmented<T extends string | number>({
  options,
  selected,
  onSelect,
  label,
  labelledBy,
  className = '',
  testId,
}: {
  options: readonly SegmentOption<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  label?: string;
  labelledBy?: string;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      className={`mp-onb-seg ${className}`.trim()}
      role="group"
      aria-label={label}
      aria-labelledby={labelledBy}
      data-testid={testId}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={o.value === selected ? 'on' : undefined}
          aria-pressed={o.value === selected}
          aria-label={o.ariaLabel}
          onClick={() => onSelect(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A right-aligned text field inside a list row. It shows `display` until it is focused, then the
 * typed text; on blur or Enter `onCommit(text)` decides what to store (the row then shows the new
 * value, or the old one again when the text was refused).
 */
export function CommitField({
  label,
  display,
  inputMode,
  onCommit,
  testId,
}: {
  label: string;
  display: string;
  inputMode: 'decimal' | 'numeric';
  onCommit: (text: string) => void;
  testId?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const cancelled = useRef(false);
  return (
    <label className="mp-onb-row" htmlFor={id}>
      <span className="mp-onb-lab">{label}</span>
      <input
        id={id}
        className="mp-onb-in mp-onb-num"
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        data-testid={testId}
        value={draft ?? display}
        onFocus={(e) => {
          setDraft(display);
          e.currentTarget.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const skip = cancelled.current;
          cancelled.current = false;
          if (!skip && draft !== null && draft.trim() !== display) onCommit(draft);
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
