// SPDX-License-Identifier: GPL-3.0-only
// The title row of a desktop dialog (desktop.css `.mh`): title, the Esc hint and Close.
import { useTranslation } from 'react-i18next';

export function DialogHead({ titleId, title, onClose }: { titleId: string; title: string; onClose(): void }) {
  const { t } = useTranslation('desktop');
  return (
    <div className="mp-desk-dialog__head">
      <h2 id={titleId}>{title}</h2>
      <span className="mp-desk-dialog__esc" aria-hidden="true">
        {t('dialog.escHint')} <kbd className="mp-key">Esc</kbd>
      </span>
      <button
        type="button"
        className="mp-desk-iconbtn"
        aria-label={t('dialog.close')}
        onClick={onClose}
        data-testid="dialog-close"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
