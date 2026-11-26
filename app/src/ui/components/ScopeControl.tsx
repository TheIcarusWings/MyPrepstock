// SPDX-License-Identifier: GPL-3.0-only
// The go-bag scope switch (docs/design/go-bag.md G 8.1 item 1, G 8.4): a real segmented control,
// a radiogroup whose segments are radios (one tab stop, arrow keys move and select). Dashboard: "At
// home | <bag> …"; Inventory and Expiring: "All | At home | <bag> …". One to three bags: every
// segment shows; four or five: the row scrolls sideways; six or more: the fixed segments plus one
// "Bags" segment that opens a picker. Each bag segment carries the bag icon; segments size to their
// label and wrap rather than truncate. iOS: the kit's `seg`; Material: segmented buttons with a
// check on the selected one.
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChoiceSheet } from '../pages/onboarding/ChoiceSheet';
// The bag picker is the onboarding ChoiceSheet, styled by onboarding.css. Importing it here also
// loads that sheet with the app shell, before Settings' overrides (settings.css), whatever chunk
// order a lazy page brings.
import '../pages/onboarding/onboarding.css';
import { getAppMode } from '../theme/mode';
import { Icon, type IconName } from './Icon';
import './ScopeControl.css';

export interface ScopeSegment {
  /** `all`, `home` or `bag:<id>` (domain/bag scopeParam). */
  value: string;
  label: string;
  /** An icon before the label (Bag setup's type: house, car). Bag segments always show the bag. */
  icon?: IconName;
}

export interface ScopeControlProps {
  /** Test id prefix of the segments (default `scope`). */
  segmentTestId?: string;
  /** Accessible name of the group ("Show readiness for"). */
  label: string;
  /** All and/or At home. */
  fixed: readonly ScopeSegment[];
  bags: readonly ScopeSegment[];
  value: string;
  onChange: (value: string) => void;
  /** The "Bags" segment and its picker (six or more bags). */
  moreLabel: string;
  pickTitle: string;
  cancelLabel: string;
  /** After the segments: the Dashboard's "+" (Add a bag). */
  trailing?: ReactNode;
  testId: string;
  className?: string;
}

const MD_CHECK = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export function ScopeControl(props: ScopeControlProps) {
  const { fixed, bags, value, onChange } = props;
  const md = getAppMode() === 'md';
  const [picking, setPicking] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const collapse = bags.length >= 6;
  const scroll = bags.length >= 4 && !collapse;
  const selectedBag = bags.find((b) => b.value === value);

  type Seg = ScopeSegment & { bag: boolean; more?: boolean };
  const segments: Seg[] = [
    ...fixed.map((s) => ({ ...s, bag: false })),
    ...(collapse
      ? [{ value: selectedBag?.value ?? '__bags', label: selectedBag?.label ?? props.moreLabel, bag: true, more: true }]
      : bags.map((s) => ({ ...s, bag: true }))),
  ];
  const checkedIndex = Math.max(0, segments.findIndex((s) => (s.more ? selectedBag !== undefined : s.value === value)));

  const choose = (seg: Seg) => {
    if (seg.more) setPicking(true);
    else onChange(seg.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const rtl = group.current ? getComputedStyle(group.current).direction === 'rtl' : false;
    let next = checkedIndex;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = segments.length - 1;
    else {
      const forward = event.key === 'ArrowDown' || (event.key === 'ArrowRight') !== rtl;
      next = (checkedIndex + (forward ? 1 : -1) + segments.length) % segments.length;
    }
    const seg = segments[next];
    if (!seg) return;
    group.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
    if (!seg.more) onChange(seg.value);
  };

  return (
    <div className={`mp-scope-row${props.className ? ` ${props.className}` : ''}`} data-testid={props.testId}>
      <div
        ref={group}
        className={`mp-scope${scroll ? ' mp-scope--scroll' : ''}`}
        role="radiogroup"
        aria-label={props.label}
        onKeyDown={onKeyDown}
      >
        {segments.map((seg, i) => {
          const checked = i === checkedIndex;
          return (
            <button
              key={seg.more ? '__bags' : seg.value}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-haspopup={seg.more ? 'dialog' : undefined}
              tabIndex={checked ? 0 : -1}
              className={checked ? 'on' : undefined}
              data-testid={seg.more ? 'scope-bags' : `${props.segmentTestId ?? 'scope'}-${seg.value}`}
              onClick={() => choose(seg)}
            >
              {md && checked && MD_CHECK}
              {seg.bag ? <Icon name="bag" size={16} /> : seg.icon && <Icon name={seg.icon} size={16} />}
              <span>{seg.label}</span>
            </button>
          );
        })}
      </div>
      {props.trailing}
      {picking && (
        <ChoiceSheet
          title={props.pickTitle}
          cancelLabel={props.cancelLabel}
          choices={bags.map((b) => ({ value: b.value, label: b.label }))}
          selected={value}
          onClose={() => setPicking(false)}
          onChoose={(v) => {
            setPicking(false);
            onChange(v);
          }}
        />
      )}
    </div>
  );
}
