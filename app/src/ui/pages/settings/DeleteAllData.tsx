// SPDX-License-Identifier: GPL-3.0-only
// "Delete all data" (error catalogue E19, docs/architecture.md 16): a two-step confirmation (a sheet
// offering "Export a backup first" and "Delete everything", then a destructive alert "Yes, delete"),
// then `deleteEverything` (snapshot files, database, notifications, share cache, in that order, each
// checked; a failure is shown with a retry), and the way back to Welcome.
// That way back is the onboarding gate's alone (AppShell): it follows the stored settings row, which
// the data operation resets, and redirects to Welcome once. This page never navigates there itself:
// a second navigation to the same route raced the gate's and could mount two Welcome pages, both
// hidden (a blank screen).
import { useIonRouter } from '@ionic/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ENABLED_LANGUAGES, setLanguage } from '../../../i18n';
import { ROUTES } from '../../../routes';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { setAppearance } from '../../theme/appearance';
import { getAppMode } from '../../theme/mode';
import { deleteEverything } from './deleteEverything';
import { setWipeNotice } from './wipeNotice';
import { DialogButton, Group, Overlay, Row } from './parts';

type Step = 'closed' | 'sheet' | 'alert';

export function DeleteAllData() {
  const { t } = useTranslation(['settings', 'common']);
  const { backup, notifications, platform, labelReader } = useServices();
  const ops = useOperations();
  const repos = useRepositories();
  const router = useIonRouter();
  const [step, setStep] = useState<Step>('closed');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const wipe = async () => {
    if (busy) return;
    platform.haptic('warning');
    setBusy(true);
    setFailed(false);
    try {
      // Snapshot files first, then the database, then notifications and the share cache; each
      // step checks its result, so success is shown only when nothing is left (M4).
      setWipeNotice(null);
      const result = await deleteEverything({
        backup,
        notifications,
        platform,
        labelReader,
        deleteData: () => ops.deleteAllData({ languages: ENABLED_LANGUAGES }),
      });
      // Everything else is gone; the label reader's files are not: Welcome shows a short notice.
      if (result.labelReader === 'failed') setWipeNotice('labelReader');
      // The new first-run settings decide the language and the appearance. By now the gate may
      // already have moved to Welcome and unmounted this page; these are app-wide, so they still apply.
      const fresh = await repos.settings.get();
      setAppearance(fresh.appearance);
      await setLanguage(fresh.language);
      setStep('closed');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (!busy) setStep('closed');
  };

  return (
    <>
      {getAppMode() === 'md' ? (
        <button
          type="button"
          className="mp-set-textbtn"
          data-testid="delete-all"
          onClick={() => setStep('sheet')}
        >
          <span>{t('settings:delete.row')}</span>
        </button>
      ) : (
        <div className="mp-set-delete">
          <Group>
            <Row
              title={t('settings:delete.row')}
              danger
              center
              testId="delete-all"
              onClick={() => setStep('sheet')}
            />
          </Group>
        </div>
      )}

      {step === 'sheet' && (
        <Overlay title={t('settings:delete.sheetTitle')} onClose={close} testId="delete-sheet">
          <p className="mp-set-body">{t('settings:delete.sheetBody')}</p>
          <DialogButton
            variant="tonal"
            testId="delete-export"
            onClick={() => {
              setStep('closed');
              router.push(ROUTES.settingsData, 'forward');
            }}
          >
            {t('settings:delete.export')}
          </DialogButton>
          <DialogButton variant="danger" testId="delete-confirm" onClick={() => setStep('alert')}>
            {t('settings:delete.confirm')}
          </DialogButton>
          <DialogButton variant="tonal" onClick={close}>
            {t('common:actions.cancel')}
          </DialogButton>
        </Overlay>
      )}
      {step === 'alert' && (
        <Overlay
          kind="alert"
          title={t('settings:delete.alertTitle')}
          onClose={close}
          testId="delete-alert"
        >
          <p className="mp-set-body">{t('settings:delete.alertBody')}</p>
          {failed && (
            <p className="mp-set-error" role="alert">
              {t('settings:delete.failed')}
            </p>
          )}
          <DialogButton variant="tonal" onClick={close}>
            {t('common:actions.cancel')}
          </DialogButton>
          <DialogButton variant="danger" testId="delete-yes" onClick={() => void wipe()}>
            {t('settings:delete.yes')}
          </DialogButton>
        </Overlay>
      )}
    </>
  );
}
