// SPDX-License-Identifier: GPL-3.0-only
// Manual barcode entry (docs/architecture.md 9.6, 16.4 E1): a numeric field that goes through the
// same rules as a scan. A number that is not 8-14 digits, or whose check digit is wrong, shows an
// inline error; when it is 8-14 digits the user may still continue with "Use it anyway" (some
// store codes carry no valid check digit).
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { hasValidCheckDigit, normaliseBarcode } from '../../../domain/barcode';
import type { Barcode } from '../../../domain/types';

export interface ManualEntryFormProps {
  onSubmit(barcode: Barcode, checkDigitValid: boolean): void;
  autoFocus?: boolean;
}

export function ManualEntryForm({ onSubmit, autoFocus }: ManualEntryFormProps) {
  const { t } = useTranslation('scan');
  const id = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<{ anyway: Barcode | null } | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = normaliseBarcode(value);
    if (code !== null && hasValidCheckDigit(code)) {
      onSubmit(code, true);
      return;
    }
    setError({ anyway: code });
  };

  const inputId = `${id}-barcode`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  return (
    <form className="mp-manual" onSubmit={submit} noValidate data-testid="manual-entry-form">
      <label className="mp-manual__label" htmlFor={inputId}>
        {t('manual.label')}
      </label>
      <input
        id={inputId}
        className="mp-manual__input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={20}
        autoFocus={autoFocus}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${helpId}` : helpId}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
      />
      <p id={helpId} className="mp-manual__help">
        {t('manual.help')}
      </p>
      {error && (
        <p id={errorId} className="mp-manual__error" role="alert">
          {t('manual.error')}
        </p>
      )}
      <button type="submit" className="mp-btn mp-btn--primary" disabled={value.trim() === ''}>
        {t('manual.submit')}
      </button>
      {error?.anyway && (
        <button
          type="button"
          className="mp-btn mp-btn--plain"
          onClick={() => error.anyway && onSubmit(error.anyway, false)}
        >
          {t('manual.useAnyway')}
        </button>
      )}
    </form>
  );
}
