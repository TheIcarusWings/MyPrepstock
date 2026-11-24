// SPDX-License-Identifier: GPL-3.0-only
// One labelled form field: the label names the control (and only the control), a hint and an error
// message are linked to it with aria-describedby.
import { useId, type ReactNode } from 'react';

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  /** Receives the props to spread on the control. */
  children(props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }): ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className="mp-item__field">
      <label className="mp-item__label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(error ? { 'aria-invalid': true as const } : {}),
      })}
      {hint && (
        <span className="mp-item__d" id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span className="mp-item__error" role="alert" id={errorId}>
          {error}
        </span>
      )}
    </div>
  );
}
