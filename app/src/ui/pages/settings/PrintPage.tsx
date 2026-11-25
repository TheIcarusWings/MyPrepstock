// SPDX-License-Identifier: GPL-3.0-only
// Settings > Print inventory sheet (docs/architecture.md 10.6, 19 T19): builds the A4 PDF on this
// device and hands it to the system share sheet (native) or a download (web). Works offline.
// Japanese and Simplified Chinese have no PDF font: the same sheet is printed as HTML through the
// system print dialog (web, where "Save as PDF" gives the file) or shared as a page (native) (14.1).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLanguageCode, LANGUAGE_INFO } from '../../../domain/languages';
import { useServices } from '../../hooks/useServices';
import { Foot, Group, SettingsFrame } from './parts';

type State =
  | 'idle'
  | 'working'
  | 'shared'
  | 'saved'
  | 'cancelled'
  | 'failed'
  | 'printed'
  | 'htmlShared'
  | 'htmlSaved';

export function PrintPage() {
  const { t, i18n } = useTranslation(['settings', 'pdf']);
  const { pdf, platform } = useServices();
  const [state, setState] = useState<State>('idle');
  const printPath = isLanguageCode(i18n.language) && LANGUAGE_INFO[i18n.language].script === 'cjk';

  const create = async () => {
    if (state === 'working') return;
    setState('working');
    try {
      const sheet = await pdf.buildInventorySheet();
      if (sheet.kind === 'pdf') {
        setState(await platform.shareFile(sheet.fileName, sheet.blob, 'application/pdf'));
        return;
      }
      const result = await platform.printHtml(sheet.html, sheet.fileName);
      setState(result === 'shared' ? 'htmlShared' : result === 'saved' ? 'htmlSaved' : result);
    } catch {
      setState('failed');
    }
  };

  const message =
    state === 'working'
      ? t(printPath ? 'pdf:page.printing' : 'pdf:page.working')
      : state === 'shared'
        ? t('pdf:page.shared')
        : state === 'saved'
          ? t('pdf:page.saved')
          : state === 'printed'
            ? t('pdf:page.printOpened')
            : state === 'htmlShared'
              ? t('pdf:page.htmlShared')
              : state === 'htmlSaved'
                ? t('pdf:page.htmlSaved')
                : state === 'failed'
                  ? t('pdf:page.failed')
                  : null;

  return (
    <SettingsFrame testId="page-print" title={t('settings:data.print')} back>
      <Group>
        <p className="mp-set-p" data-testid="print-intro">
          {t(printPath ? 'pdf:page.introPrint' : 'pdf:page.intro')}
        </p>
        <button
          type="button"
          className="mp-onb-btn"
          data-testid="print-create"
          disabled={state === 'working'}
          onClick={() => void create()}
        >
          <span>{t(printPath ? 'pdf:page.print' : 'pdf:page.create')}</span>
        </button>
      </Group>
      {message && (
        <Foot testId="print-status">
          <span role="status">{message}</span>
        </Foot>
      )}
    </SettingsFrame>
  );
}
