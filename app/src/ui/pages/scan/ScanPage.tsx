// SPDX-License-Identifier: GPL-3.0-only
// The Scan route: a tab on iOS and the PWA (/tabs/scan), a full-screen page from the Android FAB
// (/scan). docs/architecture.md 10.1, 11.5. The camera runs only while the page is on screen.
import {
  IonContent,
  IonPage,
  useIonRouter,
  useIonViewDidEnter,
  useIonViewWillLeave,
} from '@ionic/react';
import { useState } from 'react';
import { ROUTES } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { ScanScreen, type ScanCallbacks } from './ScanScreen';
import './ScanPage.css';

export type { NoBarcodeKind, ScanCallbacks, ScanDetection } from './ScanScreen';

export function ScanPage(props: ScanCallbacks) {
  const mode = getAppMode();
  const router = useIonRouter();
  // Mounted means on screen; Ionic keeps tab pages mounted, so its view events refine that.
  const [active, setActive] = useState(true);
  useIonViewDidEnter(() => setActive(true));
  useIonViewWillLeave(() => setActive(false));

  const close = () => {
    if (router.canGoBack()) router.goBack();
    else router.push(ROUTES.home, 'back', 'replace');
  };

  return (
    <IonPage data-testid="page-scan" className="mp-scan-page">
      <IonContent fullscreen scrollY={false} className="mp-scan-content">
        <ScanScreen
          active={active}
          mode={mode}
          onClose={props.onClose ?? close}
          {...withoutClose(props)}
        />
      </IonContent>
    </IonPage>
  );
}

function withoutClose({ onDetected, onAddWithoutBarcode }: ScanCallbacks): ScanCallbacks {
  return { onDetected, onAddWithoutBarcode };
}
