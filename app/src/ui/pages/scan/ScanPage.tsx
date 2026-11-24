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
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { addBarcodePath, addKindPath, ROUTES } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { ScanScreen, type ScanCallbacks } from './ScanScreen';
import './ScanPage.css';

export type { NoBarcodeKind, ScanCallbacks, ScanDetection } from './ScanScreen';

export function ScanPage(props: ScanCallbacks) {
  const mode = getAppMode();
  const router = useIonRouter();
  // Mounted means on screen; Ionic keeps tab pages mounted, so its view events refine that.
  const [viewActive, setViewActive] = useState(true);
  useIonViewDidEnter(() => setViewActive(true));
  useIonViewWillLeave(() => setViewActive(false));
  // The add flow opens over this page (it is not a tab): the camera is released while it is open,
  // and scanning resumes when the route comes back (docs/architecture.md 10.1 rule 10, 9.1).
  const { pathname } = useLocation();
  const onScanRoute = pathname === ROUTES.scanTab || pathname === ROUTES.scanFull;
  const active = viewActive && onScanRoute;
  const resumeScan = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!onScanRoute) return;
    resumeScan.current?.();
    resumeScan.current = null;
  }, [onScanRoute]);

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
          // Scan detect and "Add without barcode" open the add flow (T16).
          onDetected={
            props.onDetected ??
            ((detection, resume) => {
              resumeScan.current = resume;
              router.push(addBarcodePath(detection.barcode));
            })
          }
          onAddWithoutBarcode={
            props.onAddWithoutBarcode ??
            ((kind) => router.push(addKindPath(kind === 'waterContainer' ? 'water' : 'item')))
          }
        />
      </IonContent>
    </IonPage>
  );
}
