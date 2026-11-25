// SPDX-License-Identifier: GPL-3.0-only
// The route `/add` (docs/architecture.md 11.5): a page over the current tab. A lazy chunk loaded with
// its `add` strings (AppShell). Query: `?barcode=` (Scan detect), `?productId=` (item detail "Add
// batch", a known product), `?kind=item|water` ("Add without barcode"); bare `/add` is an item by hand.
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { normaliseBarcode } from '../../../domain/barcode';
import { ROUTES } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { AddFlow, type AddEntry } from './AddFlow';

export function parseAddEntry(search: string): AddEntry {
  const params = new URLSearchParams(search);
  const barcode = params.get('barcode');
  if (barcode !== null) return { type: 'barcode', barcode: normaliseBarcode(barcode) ?? barcode };
  const productId = params.get('productId');
  if (productId) return { type: 'product', productId };
  return { type: 'kind', kind: params.get('kind') === 'water' ? 'water' : 'item' };
}

export function AddPage() {
  const router = useIonRouter();
  const { search } = useLocation();
  const entry = useMemo(() => parseAddEntry(search), [search]);
  const fromScan = entry.type === 'barcode';

  const leave = useCallback(() => {
    if (router.canGoBack()) router.goBack();
    else router.push(ROUTES.home, 'back', 'replace');
  }, [router]);
  // After a scan the Scan screen is behind: Done goes to the Dashboard, not back to the camera.
  const close = useCallback(() => {
    if (fromScan) router.push(ROUTES.home, 'root', 'replace');
    else leave();
  }, [fromScan, leave, router]);
  // After a scan the scanner is right behind this page; from anywhere else it is opened.
  const scanNext = useCallback(() => {
    if (fromScan && router.canGoBack()) router.goBack();
    else router.push(getAppMode() === 'ios' ? ROUTES.scanTab : ROUTES.scanFull);
  }, [fromScan, router]);

  return (
    <IonPage data-testid="page-add" className="mp-add-page">
      <IonContent className="mp-add__content" scrollY>
        <AddFlow key={search} entry={entry} onLeave={leave} onClose={close} onScanNext={scanNext} />
      </IonContent>
    </IonPage>
  );
}

export default AddPage;
