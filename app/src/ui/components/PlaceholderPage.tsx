// SPDX-License-Identifier: GPL-3.0-only
// Placeholder body of a tab until its screen task (T7 to T13) replaces it: a title and the empty
// message only. Not a "coming soon" feature: it is replaced before any store build.
import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { getAppMode } from '../theme/mode';
import './PlaceholderPage.css';

export type PlaceholderTitleKey =
  'appName' | 'nav.dashboard' | 'nav.inventory' | 'nav.scan' | 'nav.expiring' | 'nav.settings';

export function PlaceholderPage({
  titleKey,
  testId,
}: {
  titleKey: PlaceholderTitleKey;
  testId: string;
}) {
  const { t } = useTranslation();
  const title = t(titleKey);
  return (
    <IonPage data-testid={testId}>
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        {getAppMode() === 'ios' && (
          <IonHeader collapse="condense">
            <IonToolbar>
              <IonTitle size="large">{title}</IonTitle>
            </IonToolbar>
          </IonHeader>
        )}
        <p className="mp-empty">{t('empty.nothingYet')}</p>
      </IonContent>
    </IonPage>
  );
}
