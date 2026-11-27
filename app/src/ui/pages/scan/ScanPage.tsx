// SPDX-License-Identifier: GPL-3.0-only
// The Scan route: a tab on iOS and the PWA (/tabs/scan), a full-screen page from the Android FAB
// (/scan). docs/architecture.md 10.1, 11.5. The camera runs only while the page is on screen.
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { addBarcodePath, addKindPath, essentialsPath, extrasOf, ROUTES } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { ScanScreen, type ScanCallbacks } from './ScanScreen';
import './ScanPage.css';

export type { NoBarcodeKind, ScanCallbacks, ScanDetection } from './ScanScreen';

export function ScanPage(props: ScanCallbacks) {
  const mode = getAppMode();
  const router = useIonRouter();
  // The camera runs while the route is Scan. Ionic keeps tab pages mounted, and the add flow opens
  // over this page, so the route (not mounting) says whether Scan is on screen: the camera is
  // released while another route shows, and scanning resumes when the route comes back
  // (docs/architecture.md 10.1 rule 10, 9.1). Ionic's view events (ionViewWillLeave / DidEnter) are
  // not used: they arrive asynchronously around page transitions, and a late "will leave" during
  // camera start-up released the camera with no "did enter" to start it again (T20 flake fix).
  const { pathname, search } = useLocation();
  // Go-bag G 8.5 rule 2: "Scan into Car kit" scans into that bag.
  const location = extrasOf(search).location ?? null;
  // add-essentials.md E 4: "Scan its barcode" from a checklist line links what is scanned to it.
  const essential = extrasOf(search).essential ?? null;
  const active = pathname === ROUTES.scanTab || pathname === ROUTES.scanFull;
  const onScanRoute = active;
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
              router.push(addBarcodePath(detection.barcode, { location, essential }));
            })
          }
          onAddWithoutBarcode={
            props.onAddWithoutBarcode ??
            ((kind) =>
              router.push(
                kind === 'essential'
                  ? essentialsPath({ location })
                  : addKindPath(kind === 'waterContainer' ? 'water' : 'item', { location }),
              ))
          }
        />
      </IonContent>
    </IonPage>
  );
}
