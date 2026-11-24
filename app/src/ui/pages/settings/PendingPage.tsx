// SPDX-License-Identifier: GPL-3.0-only
// The destination of a Settings row whose screen belongs to a later task (Export and import: T18,
// Print: T19, the tip jar: T21). It is the page frame and nothing else, so the row never leads to a
// blank route. Not a "coming soon" screen: the owning task replaces it before any store build.
import { useTranslation } from 'react-i18next';
import { SettingsFrame } from './parts';

export function PendingPage({
  testId,
  titleKey,
}: {
  testId: string;
  titleKey: 'data.export' | 'data.print' | 'about.support';
}) {
  const { t } = useTranslation('settings');
  return (
    <SettingsFrame testId={testId} title={t(titleKey)} back>
      {null}
    </SettingsFrame>
  );
}
