// SPDX-License-Identifier: GPL-3.0-only
// Settings > Print inventory sheet (docs/architecture.md 10.6, 19 T19): builds the A4 PDF on this
// device and hands it to the system share sheet (native) or a download (web). Works offline.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../hooks/useServices';
import { Foot, Group, SettingsFrame } from './parts';

type State = 'idle' | 'working' | 'shared' | 'saved' | 'cancelled' | 'failed';

export function PrintPage() {
  const { t } = useTranslation(['settings', 'pdf']);
  const { pdf, platform } = useServices();
  const [state, setState] = useState<State>('idle');

  const create = async () => {
    if (state === 'working') return;
    setState('working');
    try {
      const { fileName, blob } = await pdf.buildInventorySheet();
      const result = await platform.shareFile(fileName, blob, 'application/pdf');
      setState(result);
    } catch {
      setState('failed');
    }
  };

  const message =
    state === 'working'
      ? t('pdf:page.working')
      : state === 'shared'
        ? t('pdf:page.shared')
        : state === 'saved'
          ? t('pdf:page.saved')
          : state === 'failed'
            ? t('pdf:page.failed')
            : null;

  return (
    <SettingsFrame testId="page-print" title={t('settings:data.print')} back>
      <Group>
        <p className="mp-set-p" data-testid="print-intro">
          {t('pdf:page.intro')}
        </p>
        <button
          type="button"
          className="mp-onb-btn"
          data-testid="print-create"
          disabled={state === 'working'}
          onClick={() => void create()}
        >
          <span>{t('pdf:page.create')}</span>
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
