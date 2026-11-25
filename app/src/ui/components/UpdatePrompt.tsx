// SPDX-License-Identifier: GPL-3.0-only
// "Update ready" prompt (docs/architecture.md 16.4 E18): shown while a new service worker waits.
// It never reloads by itself; the Reload button does, and the person can dismiss it.
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PwaUpdateStore } from '../../services/pwa/types';
import './UpdatePrompt.css';

export function UpdatePrompt({ store }: { store: PwaUpdateStore }) {
  const { t } = useTranslation();
  const waiting = useSyncExternalStore(store.subscribe, store.getSnapshot, () => false);
  if (!waiting) return null;
  return (
    <div className="mp-update" role="status" data-testid="update-prompt">
      <span className="mp-update__text">
        <strong>{t('update.title')}</strong> {t('update.body')}
      </span>
      <button type="button" className="mp-update__action" onClick={() => void store.apply()}>
        {t('update.reload')}
      </button>
      <button
        type="button"
        className="mp-update__close"
        aria-label={t('actions.done')}
        onClick={() => store.dismiss()}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
