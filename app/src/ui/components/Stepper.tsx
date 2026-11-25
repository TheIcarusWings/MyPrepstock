// SPDX-License-Identifier: GPL-3.0-only
// Stepper: the "- 1 +" control of the design kit (`.stp`): two 44 px buttons around a tabular
// number. It stops at `min` and `max` (E5: the Use stepper stops at the stock). Shared by item
// detail (amount to use, containers refilled, batch quantity) and later by the add flow.
import { useOptionalServices } from '../hooks/useServices';
import './Stepper.css';

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange(value: number): void;
  /** Accessible name of the whole control ("Amount to use"). */
  label: string;
  decrementLabel: string;
  incrementLabel: string;
  className?: string;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function Stepper({
  value,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  onChange,
  label,
  decrementLabel,
  incrementLabel,
  className,
}: StepperProps) {
  const platform = useOptionalServices()?.platform;
  const current = clamp(value, min, max);
  const move = (delta: number) => {
    const next = clamp(current + delta, min, max);
    if (next === current) return;
    // The haptics map (docs/architecture.md 10.8.3): `selection` on steppers.
    platform?.haptic('selection');
    onChange(next);
  };
  return (
    <div
      className={`mp-stepper${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className="mp-stepper__btn"
        aria-label={decrementLabel}
        disabled={current <= min}
        onClick={() => move(-step)}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M5 12h14" />
        </svg>
      </button>
      <output className="mp-stepper__value" aria-live="polite">
        {current}
      </output>
      <button
        type="button"
        className="mp-stepper__btn"
        aria-label={incrementLabel}
        disabled={current >= max}
        onClick={() => move(step)}
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}
