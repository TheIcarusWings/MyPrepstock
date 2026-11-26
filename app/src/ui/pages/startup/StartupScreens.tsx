// SPDX-License-Identifier: GPL-3.0-only
// The blocking screens of the start-up gate (docs/architecture.md 11.4, 16.4): E12 upgrade failed,
// E13 data from a newer version, E15 no storage, and the Restore screen (E14, §10.4.6). They use
// the empty-state layout and get everything they need as props: no data hooks, because the
// database is not usable (errors) or not routed yet (restore).
import { IonButton, IonContent, IonPage } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LocalDate } from '../../../domain/types';
import { formatDate } from '../../../i18n/format';
import './StartupScreens.css';

export type StartupErrorKind = 'upgradeFailed' | 'newerVersion' | 'unavailable';

export function StartupErrorScreen({
  kind,
  onRetry,
  onExport,
}: {
  kind: StartupErrorKind;
  onRetry?: () => void;
  /** E12: resolves to false when the file could not be shared. */
  onExport?: () => Promise<boolean>;
}) {
  const { t } = useTranslation('startup');
  const [exportFailed, setExportFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <IonPage data-testid={`startup-${kind}`}>
      <IonContent>
        <main className="mp-startup" role="alert">
          <h1 className="mp-startup__title">{t(`${kind}.title`)}</h1>
          <p className="mp-startup__body">{t(`${kind}.body`)}</p>
          {kind === 'upgradeFailed' && (
            <div className="mp-startup__actions">
              <IonButton expand="block" onClick={onRetry} disabled={busy}>
                {t('upgradeFailed.retry')}
              </IonButton>
              <IonButton
                expand="block"
                fill="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setExportFailed(!(await onExport?.()));
                  setBusy(false);
                }}
              >
                {t('upgradeFailed.export')}
              </IonButton>
              {exportFailed && (
                <p className="mp-startup__note">{t('upgradeFailed.exportFailed')}</p>
              )}
            </div>
          )}
        </main>
      </IonContent>
    </IonPage>
  );
}

/** The device-local calendar date of an instant (for "From 23 Nov 2026"). */
function localDateOf(instant: string): LocalDate {
  const d = new Date(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function RestoreScreen({
  exportedAt,
  products,
  batches,
  onRestore,
  onStartFresh,
}: {
  exportedAt: string;
  products: number;
  batches: number;
  /** Resolves to false when the restore failed (the screen stays). */
  onRestore: () => Promise<boolean>;
  onStartFresh: () => void;
}) {
  const { t } = useTranslation('startup');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // m8: once onboarding is done the safety copy is overwritten, so "Start fresh" asks first.
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <IonPage data-testid="startup-restore-confirm">
        <IonContent>
          <main className="mp-startup" role="alertdialog" aria-labelledby="mp-fresh-title">
            <h1 className="mp-startup__title" id="mp-fresh-title">
              {t('restore.confirmTitle')}
            </h1>
            <p className="mp-startup__body">{t('restore.confirmBody')}</p>
            <div className="mp-startup__actions">
              <IonButton expand="block" color="danger" data-testid="start-fresh-yes" onClick={onStartFresh}>
                {t('restore.confirmYes')}
              </IonButton>
              <IonButton expand="block" fill="outline" onClick={() => setConfirming(false)}>
                {t('restore.confirmNo')}
              </IonButton>
            </div>
          </main>
        </IonContent>
      </IonPage>
    );
  }
  return (
    <IonPage data-testid="startup-restore">
      <IonContent>
        <main className="mp-startup">
          <h1 className="mp-startup__title">{t('restore.title')}</h1>
          <p className="mp-startup__summary">
            {t('restore.summary', { date: formatDate(localDateOf(exportedAt)), products, batches })}
          </p>
          <p className="mp-startup__body">{t('restore.body')}</p>
          <div className="mp-startup__actions">
            <IonButton
              expand="block"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await onRestore();
                setFailed(!ok);
                setBusy(false);
              }}
            >
              {t('restore.restore')}
            </IonButton>
            <IonButton
              expand="block"
              fill="outline"
              disabled={busy}
              data-testid="start-fresh"
              onClick={() => setConfirming(true)}
            >
              {t('restore.startFresh')}
            </IonButton>
            {failed && (
              <p className="mp-startup__note" role="alert">
                {t('restore.failed')}
              </p>
            )}
          </div>
        </main>
      </IonContent>
    </IonPage>
  );
}
