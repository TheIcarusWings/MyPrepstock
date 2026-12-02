// SPDX-License-Identifier: GPL-3.0-only
// The route `/add` (docs/architecture.md 11.5): a page over the current tab. A lazy chunk loaded with
// its `add` strings (AppShell). Query: `?barcode=` (Scan detect), `?productId=` (item detail "Add
// batch", a known product), `?kind=item|water` ("Add without barcode"); bare `/add` is an item by hand.
// `?essential=` and `?location=` combine as docs/design/add-essentials.md E 4 says; `?name=` presets
// the name of an item by hand (the picker's "Add “…” as a normal item").
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { useCallback, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normaliseBarcode } from '../../../domain/barcode';
import { addKindPath, essentialsPath, extrasOf, ROUTES, scanPath } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { markOpenedFromPicker, openedFromPickerAt, setScanLine } from '../essentials/linking';
import { setScanPlace } from '../scan/scanPlace';
import { AddFlow, type AddEntry } from './AddFlow';

export function parseAddEntry(search: string): AddEntry {
  const params = new URLSearchParams(search);
  // Go-bag G 8.5 rule 2: `location` presets the bag; `essential` links a kit gap row's new product.
  const location = params.get('location');
  const essential = params.get('essential');
  const extras = extrasOf(search);
  const name = extras.name;
  // shopping-list.md SL 8: the shopping line this add is for, and the amount it starts at.
  const quantity = Number(extras.quantity);
  const preset = {
    ...(location ? { locationId: location } : {}),
    ...(essential ? { essentialId: essential } : {}),
    ...(extras.shopping ? { shopping: extras.shopping } : {}),
    ...(Number.isInteger(quantity) && quantity >= 1 && quantity <= 9999 ? { quantity } : {}),
  };
  const barcode = params.get('barcode');
  if (barcode !== null) return { type: 'barcode', barcode: normaliseBarcode(barcode) ?? barcode, ...preset };
  const productId = params.get('productId');
  if (productId) return { type: 'product', productId, ...preset };
  const kind = params.get('kind') === 'water' ? 'water' : 'item';
  return { type: 'kind', kind, ...preset, ...(kind === 'item' && name ? { name } : {}) };
}

export function AddPage() {
  const router = useIonRouter();
  const { pathname, search } = useLocation();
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
  const scanNext = useCallback(
    (locationId?: string) => {
      const into = locationId ?? entry.locationId ?? null;
      // "Scan next" is offered when the add was not for a checklist line (or was unlinked from it):
      // the scanner behind this page must not link the next product to that line.
      setScanLine(null);
      // "Scan next into Go-bag" keeps the bag for the next scan (go-bag G 8.5 rule 3).
      setScanPlace(into);
      // Back to the scanner behind this page when it already scans into the same place.
      if (fromScan && router.canGoBack() && into === (entry.locationId ?? null)) router.goBack();
      else router.push(scanPath(getAppMode(), { location: into }));
    },
    [fromScan, router, entry],
  );
  // add-essentials.md E 7.4: back to the picker this add came from, or the picker in its place, so
  // Back from the picker never returns to Saved.
  const anotherEssential = useCallback(
    (locationId?: string) => {
      const here = `${pathname}${search}`;
      if (openedFromPickerAt() === here && router.canGoBack()) router.goBack();
      else router.push(essentialsPath({ location: locationId ?? null }), 'none', 'replace');
    },
    [pathname, search, router],
  );
  // "Next on the list" takes this add's place; the picker behind it stays the one to go back to.
  const nextEssential = useCallback(
    (essentialId: string, locationId?: string) => {
      const next = addKindPath('item', { essential: essentialId, location: locationId ?? null });
      if (openedFromPickerAt() === `${pathname}${search}`) markOpenedFromPicker(next);
      router.push(next, 'forward', 'replace');
    },
    [pathname, search, router],
  );
  const scanEssential = useCallback(
    (essentialId: string, locationId?: string) => {
      setScanLine(essentialId);
      setScanPlace(locationId ?? null);
      router.push(scanPath(getAppMode(), { essential: essentialId, location: locationId ?? null }), 'forward', 'replace');
    },
    [router],
  );

  // shopping-list.md SL 8: Next, Scan the next one and Finish later take this add's place.
  // "Finish later" returns to the list this queue was started from (the queue page gave its place).
  const go = useCallback(
    (path: string) => {
      if (path === ROUTES.shopping && router.canGoBack()) router.goBack();
      else router.push(path, 'forward', 'replace');
    },
    [router],
  );
  const [toastHost, setToastHost] = useState<HTMLDivElement | null>(null);

  return (
    <IonPage data-testid="page-add" className="mp-add-page">
      <IonContent className="mp-add__content" scrollY>
        <AddFlow
          onGo={go}
          toastHost={toastHost}
          key={search}
          entry={entry}
          onLeave={leave}
          onClose={close}
          onScanNext={scanNext}
          onAddAnotherEssential={anotherEssential}
          onNextEssential={nextEssential}
          onScanEssential={scanEssential}
        />
      </IonContent>
      <div className="mp-add__toastslot" ref={setToastHost} />
    </IonPage>
  );
}

export default AddPage;
