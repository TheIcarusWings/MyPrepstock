// SPDX-License-Identifier: GPL-3.0-only
// The Scan route: a tab on iOS and the PWA (/tabs/scan), a full-screen page from the Android FAB
// (/scan). docs/architecture.md 10.1, 11.5. The camera runs only while the page is on screen.
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { pickerOrder } from '../../../domain/essentialsPicker';
import { formatList } from '../../../i18n/format';
import { useEssentials } from '../../hooks/useReadiness';
import { useLocation } from 'react-router-dom';
import { addBarcodePath, addKindPath, essentialsPath, extrasOf, ROUTES } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { scanLineIs, setScanLine } from '../essentials/linking';
import { scanPlaceIs, setScanPlace } from './scanPlace';
import { scanShoppingIs, setScanShopping } from './scanShopping';
import { ScanScreen, type ScanCallbacks } from './ScanScreen';
import './ScanPage.css';

export type { NoBarcodeKind, ScanCallbacks, ScanDetection } from './ScanScreen';

/**
 * add-essentials.md E 3 entry 2: "An essential from your checklist" and, on a second line, "10 still
 * to add: …" or "All 14 done"; `null` when the checklist has no line the flow can fill (E 8).
 */
function useEssentialChoice(): string | null {
  const { t } = useTranslation('scan');
  const { t: tp } = useTranslation('presets');
  const essentials = useEssentials();
  if (!essentials || !essentials.statuses.some((s) => s.item.rule.kind === 'linkedProducts')) return null;
  const unmet = pickerOrder(essentials.statuses);
  const sub =
    unmet.length === 0
      ? t('noBarcode.essentialDone', { count: essentials.total })
      : t('noBarcode.essentialLeft', {
          count: unmet.length,
          items: formatList(
            unmet.slice(0, 3).map((s) => (tp as unknown as (k: string) => string)(s.item.labelKey)),
            'enumeration',
          ),
        });
  return `${t('noBarcode.essential')}\n${sub}`;
}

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
  // Go-bag G 8.5 rule 2: "Scan into Car kit" scans into that bag, for that scan only. The Scan tab
  // remembers its last address, `?location=` included, so the address counts only while the bag was
  // set by the tap that opened the scanner (scanPlace.ts); it is cleared below like the line.
  const placeInAddress = extrasOf(search).location ?? null;
  const location = scanPlaceIs(placeInAddress) ? placeInAddress : null;
  const essentialChoice = useEssentialChoice();
  // add-essentials.md E 4: "Scan its barcode" from a checklist line links what is scanned to it.
  // The Scan tab remembers its last address, `?essential=` included, so the address counts only
  // while the line was set by that tap (linking.ts); leaving the scanner for anything but the add
  // flow in front of it clears the line, and later scans are plain scans again.
  const lineInAddress = extrasOf(search).essential ?? null;
  const essential = scanLineIs(lineInAddress) ? lineInAddress : null;
  // shopping-list.md SL 8: a scan for the shopping list (a line, or `queue`) carries it to the add.
  const shopping = scanShoppingIs(extrasOf(search).shopping);
  const active = pathname === ROUTES.scanTab || pathname === ROUTES.scanFull;
  useEffect(() => {
    if (!active && pathname !== ROUTES.add) {
      setScanLine(null);
      setScanPlace(null);
      setScanShopping(null);
    }
  }, [active, pathname]);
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
          essentialChoice={essentialChoice}
          onClose={props.onClose ?? close}
          // Scan detect and "Add without barcode" open the add flow (T16).
          onDetected={
            props.onDetected ??
            ((detection, resume) => {
              resumeScan.current = resume;
              router.push(addBarcodePath(detection.barcode, { location, essential, shopping }));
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
