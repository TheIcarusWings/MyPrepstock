// SPDX-License-Identifier: GPL-3.0-only
// Settings > Export and import (docs/architecture.md 10.5, 19 T18; artboard Export-Import): the JSON
// backup and the CSV through the share sheet, the last-backup line (S10), and the import: pick a file,
// a preview that writes nothing, the conflict rule, then one Import tap. Errors: E8 (the file), E9
// (the apply), E10 (the share), and E16 (three failed safety copies).
import { useIonRouter } from '@ionic/react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConflictRule, ImportPreview, IsoInstant } from '../../../domain/types';
import { formatDate } from '../../../i18n/format';
import { setLanguage } from '../../../i18n';
import { ROUTES } from '../../../routes';
import type { ImportErrorDetail, ImportError, ImportOutcome } from '../../../services/exportImport/types';
import { useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { UndoToast } from '../../components/UndoToast';
import { setAppearance } from '../../theme/appearance';
import { Foot, Group, Row, Section, SettingsFrame } from '../settings/parts';
import { SettingsIcon } from '../settings/icons';
import { ImportPreviewCard } from './ImportPreviewCard';
import { daysSince, importButton, importErrorText, localDateOf, type T } from './text';
import './exportImport.css';

type Share = 'json' | 'csv';

type Imported =
  | { stage: 'none' }
  | { stage: 'reading' }
  | { stage: 'error'; error: ImportError; detail?: ImportErrorDetail }
  | { stage: 'preview'; token: string; preview: ImportPreview }
  | { stage: 'done'; outcome: ImportOutcome; restored: boolean };

export function ExportImportPage() {
  const { t } = useTranslation(['exportImport', 'settings', 'common']);
  const tx = t as unknown as T;
  const { exportImport, platform, backup, clock } = useServices();
  const repos = useRepositories();
  const router = useIonRouter();

  const [lastExport, setLastExport] = useState<IsoInstant | null | undefined>(undefined);
  const [safetyCopyFailed, setSafetyCopyFailed] = useState(false);
  const [shareFailed, setShareFailed] = useState<{ kind: Share; id: number } | null>(null);
  const [imported, setImported] = useState<Imported>({ stage: 'none' });
  const [rule, setRule] = useState<ConflictRule>('keepNewest');
  const [applying, setApplying] = useState(false);
  const [applyFailed, setApplyFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void exportImport.lastExportAt().then(
      (at) => live && setLastExport(at),
      () => live && setLastExport(null),
    );
    // E16: three failed automatic copies in a row.
    void backup.status().then(
      (s) => live && setSafetyCopyFailed(s.consecutiveFailures >= 3),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [exportImport, backup]);

  const share = useCallback(
    async (kind: Share) => {
      setShareFailed(null);
      try {
        const file = await (kind === 'json' ? exportImport.exportJson() : exportImport.exportCsv());
        const result = await platform.shareFile(
          file.fileName,
          file.text,
          kind === 'json' ? 'application/json' : 'text/csv',
        );
        if (result === 'failed') {
          setShareFailed({ kind, id: Date.now() });
          return;
        }
        // A cancelled share sheet changes nothing (E10); a backup that reached it is the last backup.
        if (kind === 'json' && (result === 'shared' || result === 'saved')) {
          await exportImport.markExported();
          setLastExport(await exportImport.lastExportAt());
        }
      } catch {
        setShareFailed({ kind, id: Date.now() });
      }
    },
    [exportImport, platform],
  );

  const choose = () => {
    // The picker has to open inside this tap, so nothing is awaited before it.
    const picking = exportImport.pickFile();
    void picking.then(async (file) => {
      if (!file) return;
      setApplyFailed(false);
      setRule('keepNewest');
      setImported({ stage: 'reading' });
      try {
        const result = await exportImport.preview(file);
        setImported(
          result.ok
            ? { stage: 'preview', token: result.token, preview: result.preview }
            : { stage: 'error', error: result.error, detail: result.detail },
        );
      } catch {
        setImported({ stage: 'error', error: 'invalid' });
      }
    });
  };

  const runImport = async () => {
    if (imported.stage !== 'preview' || applying) return;
    setApplying(true);
    setApplyFailed(false);
    try {
      const outcome = await exportImport.apply(imported.token, rule);
      const restored = imported.preview.restoresSettings;
      if (restored) {
        // A restore brings its own language and appearance.
        const settings = await repos.settings.get();
        setAppearance(settings.appearance);
        await setLanguage(settings.language);
      }
      setImported({ stage: 'done', outcome, restored });
    } catch {
      setApplyFailed(true);
    } finally {
      setApplying(false);
    }
  };

  const today = clock.today();
  const lastLine =
    lastExport === undefined
      ? null
      : lastExport === null
        ? t('exportImport:export.noBackup')
        : t('exportImport:export.lastBackup', {
            date: formatDate(localDateOf(lastExport)),
            ago: t('exportImport:export.ago', { days: daysSince(lastExport, today) }),
          });

  const exportButton = (kind: Share) => (
    <button
      type="button"
      className="mp-xi-export"
      data-testid={kind === 'json' ? 'export-json' : 'export-csv'}
      aria-label={t(kind === 'json' ? 'exportImport:export.backup.a11y' : 'exportImport:export.csv.a11y')}
      onClick={() => void share(kind)}
    >
      <span>
        <SettingsIcon name="export" size={16} />
        {t(kind === 'json' ? 'exportImport:export.backup.action' : 'exportImport:export.csv.action')}
      </span>
    </button>
  );

  const hasFile = imported.stage !== 'none';

  return (
    <SettingsFrame
      testId="page-data"
      title={t('exportImport:title')}
      back
      overlay={
        shareFailed && (
          <UndoToast
            key={shareFailed.id}
            message={t('exportImport:export.shareFailed')}
            actionLabel={t('exportImport:export.retry')}
            onAction={() => void share(shareFailed.kind)}
            onDismiss={() => setShareFailed(null)}
          />
        )
      }
    >
      <Section title={t('exportImport:export.section')}>
        <Group>
          <Row
            icon="file"
            title={t('exportImport:export.backup.title')}
            detail={t('exportImport:export.backup.detail')}
            trailing={exportButton('json')}
            testId="row-export-json"
          />
          <Row
            icon="sheet"
            title={t('exportImport:export.csv.title')}
            detail={t('exportImport:export.csv.detail')}
            trailing={exportButton('csv')}
            testId="row-export-csv"
          />
          <Row
            icon="print"
            title={t('settings:data.print')}
            detail={t('settings:data.printDetail')}
            testId="row-print"
            onClick={() => router.push(ROUTES.settingsPrint, 'forward')}
          />
        </Group>
      </Section>
      {lastLine && <Foot testId="last-backup">{lastLine}</Foot>}
      {safetyCopyFailed && (
        <Foot testId="safety-copy-failed">{t('exportImport:export.safetyCopyFailed')}</Foot>
      )}

      <Section title={t('exportImport:import.section')}>
        <Group>
          <button
            type="button"
            className="mp-onb-row mp-set-row"
            data-testid="import-choose"
            disabled={imported.stage === 'reading' || applying}
            onClick={choose}
          >
            <span className="mp-set-ic">
              <SettingsIcon name="import" size={18} />
            </span>
            <span className="mp-onb-g">
              <span className="mp-onb-t mp-xi-accent">
                {t(hasFile ? 'exportImport:import.chooseAnother' : 'exportImport:import.choose')}
              </span>
              <span className="mp-onb-d">
                {imported.stage === 'reading'
                  ? t('exportImport:import.reading')
                  : t('exportImport:import.chooseDetail')}
              </span>
            </span>
          </button>
        </Group>
      </Section>

      {imported.stage === 'error' && (
        <>
          <Section title={t('exportImport:preview.section')}>
            <Group testId="import-preview">
              <p className="mp-xi-message" role="alert" data-testid="import-error">
                {importErrorText(tx, imported.error, imported.detail)}
                <br />
                {t('exportImport:error.nothingChanged')}
              </p>
            </Group>
          </Section>
        </>
      )}

      {imported.stage === 'done' && (
        <>
          <Section title={t('exportImport:import.section')}>
            <Group testId="import-done">
              <p className="mp-xi-message mp-xi-message--ok" role="status">
                {imported.restored
                  ? t('exportImport:result.restored')
                  : imported.outcome.added + imported.outcome.updated === 0
                    ? t('exportImport:result.unchanged')
                    : t('exportImport:result.done', {
                        added: imported.outcome.added,
                        updated: imported.outcome.updated,
                      })}
              </p>
            </Group>
          </Section>
        </>
      )}

      {imported.stage === 'preview' && (
        <ImportPreviewCard
          preview={imported.preview}
          rule={rule}
          onRule={setRule}
          button={importButton(tx, imported.preview)}
          applying={applying}
          failed={applyFailed}
          onImport={() => void runImport()}
          onCancel={() => {
            setImported({ stage: 'none' });
            setApplyFailed(false);
          }}
        />
      )}
    </SettingsFrame>
  );
}
