// SPDX-License-Identifier: GPL-3.0-only
// Meter: a horizontal progress bar (kit.css `.mt`), 10 px tall. The fill is `value` of the track,
// clamped to 0..1 (docs/architecture.md 8.2: `min(1, stock / target)`). It is an image to assistive
// technology, so the caller passes the sentence that says what it shows ("52.5 of 70 litres").
import './Meter.css';

export interface MeterProps {
  /** Fill, 0 to 1. Values outside the range are clamped; NaN reads as 0. */
  value: number;
  /** Accessible name: what the bar shows, with the numbers. */
  label: string;
  className?: string;
}

/** The fill as a whole percentage, clamped to 0..100 (the artboards print 75% and 86%). */
export function meterPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 100);
}

export function Meter({ value, label, className }: MeterProps) {
  const percent = meterPercent(value);
  return (
    <div
      className={className ? `mp-meter ${className}` : 'mp-meter'}
      role="img"
      aria-label={label}
      data-testid="meter"
      data-percent={percent}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}
