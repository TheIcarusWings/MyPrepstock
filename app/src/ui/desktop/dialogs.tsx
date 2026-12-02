// SPDX-License-Identifier: GPL-3.0-only
// The add flow and the kit review as centred dialogs over the current page (docs/design/desktop-web.md
// §4.6, §5.1, §5.2 rule 4). Each dialog is a query parameter (`?add=…`, `?dialog=kit-review`), so the
// page under it stays mounted and Back, Forward and reload work. Opening pushes one history entry;
// steps inside the flow do not touch the history; closing goes back when the entry before is the same
// path without the parameter, else replaces.
import { IonContent, IonModal, useIonRouter } from '@ionic/react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory, useLocation } from 'react-router-dom';
import { withNamespaces } from '../../i18n';
import { normaliseBarcode } from '../../domain/barcode';
import type { Barcode } from '../../domain/types';
import {
  ADD_PARAM,
  addKindPath,
  DIALOG_PARAM,
  ESSENTIALS_DIALOG,
  essentialsPath,
  KIT_REVIEW_DIALOG,
  splitAddValue,
  withParam,
} from '../../routes';
import type { AddEntry } from '../pages/add/AddFlow';
import { DesktopScanStep } from './DesktopScanStep';
import { DialogHead } from './DialogHead';
import { Embedded } from './Embedded';

const AddFlow = lazy(() =>
  withNamespaces(['add', 'reminders', 'scan', 'essentials', 'shopping'], () => import('../pages/add/AddFlow')).then((m) => ({
    default: m.AddFlow,
  })),
);

// The essentials picker (docs/design/add-essentials.md E 9): its own chunk with its strings.
const EssentialsScreen = lazy(() =>
  withNamespaces(['essentials'], () => import('../pages/essentials/EssentialsScreen')).then((m) => ({
    default: m.EssentialsScreen,
  })),
);

const KitReviewScreen = lazy(() =>
  withNamespaces(['kitReview', 'inventory'], () => import('../pages/kitReview/KitReviewScreen')).then(
    (m) => ({ default: m.KitReviewScreen }),
  ),
);

/** The add flow's entry of a `?add=` value; `null` for the scan step. */
export function entryOf(raw: string): AddEntry | null {
  const { base: value, extras } = splitAddValue(raw);
  const quantity = Number(extras.quantity);
  const preset = {
    ...(extras.location ? { locationId: extras.location } : {}),
    ...(extras.essential ? { essentialId: extras.essential } : {}),
    // docs/design/shopping-list.md SL 8: the shopping line and the amount it starts at.
    ...(extras.shopping ? { shopping: extras.shopping } : {}),
    ...(Number.isInteger(quantity) && quantity >= 1 && quantity <= 9999 ? { quantity } : {}),
  };
  if (value === 'scan') return null;
  // add-essentials.md E 4: "Add “candles” as a normal item" presets the name.
  if (value === 'item' && extras.name) return { type: 'kind', kind: 'item', ...preset, name: extras.name };
  if (value.startsWith('barcode:')) {
    const code = value.slice('barcode:'.length);
    return { type: 'barcode', barcode: normaliseBarcode(code) ?? code, ...preset };
  }
  if (value.startsWith('product:')) return { type: 'product', productId: value.slice('product:'.length), ...preset };
  return { type: 'kind', kind: value === 'water' ? 'water' : 'item', ...preset };
}

/** The bag a `?add=scan|location=…` value scans into. */
function scanLocationOf(raw: string | null): string | undefined {
  return raw ? (splitAddValue(raw).extras.location ?? undefined) : undefined;
}

/** The checklist line a `?add=scan|essential=…` value scans for (add-essentials.md E 4). */
function scanEssentialOf(raw: string | null): string | undefined {
  return raw ? (splitAddValue(raw).extras.essential ?? undefined) : undefined;
}

/**
 * Closes the dialog of `param`: back when the previous entry is this path without it, else a
 * replace. `previous` is the location seen before the dialog opened.
 */
function useCloseDialog(param: string, previous: { pathname: string; search: string } | null) {
  const history = useHistory();
  const location = useLocation();
  return useCallback(() => {
    const bare = withParam(location, param, null);
    const before = previous ? `${previous.pathname}${previous.search}` : null;
    if (before === bare && history.length > 1) history.goBack();
    else history.replace(bare);
  }, [history, location, param, previous]);
}

/** Remembers the location before the one where `param` appeared. */
function usePreviousWithout(param: string) {
  const location = useLocation();
  const last = useRef<{ pathname: string; search: string } | null>(null);
  const before = useRef<{ pathname: string; search: string } | null>(null);
  const has = new URLSearchParams(location.search).has(param);
  useEffect(() => {
    if (!has) last.current = { pathname: location.pathname, search: location.search };
    else if (last.current) before.current = last.current;
  }, [has, location.pathname, location.search]);
  return has ? (before.current ?? last.current) : null;
}

export function AddDialog() {
  const { t } = useTranslation('desktop');
  const location = useLocation();
  const history = useHistory();
  const value = new URLSearchParams(location.search).get(ADD_PARAM);
  const previous = usePreviousWithout(ADD_PARAM);
  const close = useCloseDialog(ADD_PARAM, previous);
  // A step of the flow inside the dialog: the scan step hands over a barcode or a kind.
  const [local, setLocal] = useState<{ for: string; entry: AddEntry | null } | null>(null);
  const [camera, setCamera] = useState(true);
  const [run, setRun] = useState(0);
  useEffect(() => setLocal(null), [value]);

  const open = value !== null;
  const entry = local && local.for === value ? local.entry : value ? entryOf(value) : null;
  const scanStep = open && entry === null;
  const go = (next: AddEntry | null) => {
    if (value === null) return;
    setLocal({ for: value, entry: next });
    setRun((n) => n + 1);
  };

  return (
    <IonModal
      isOpen={open}
      className={`mp-desk-modal mp-desk-modal--add${scanStep ? ' mp-desk-modal--fit' : ''}${scanStep && camera ? ' mp-desk-modal--wide' : ''}`}
      backdropDismiss={scanStep}
      onDidDismiss={() => {
        if (new URLSearchParams(window.location.search).has(ADD_PARAM)) close();
      }}
      aria-labelledby="mp-add-title"
    >
      <div className="mp-desk-dialog" data-testid="add-dialog">
        <DialogHead titleId="mp-add-title" title={t('add.title')} onClose={close} />
        {scanStep ? (
          <div className="mp-desk-dialog__body">
            <DesktopScanStep
              key={run}
              onBarcode={(barcode: Barcode) => {
                const locationId = scanLocationOf(value);
                const essentialId = scanEssentialOf(value);
                go({ type: 'barcode', barcode, ...(locationId ? { locationId } : {}), ...(essentialId ? { essentialId } : {}) });
              }}
              onKind={(kind) => {
                const locationId = scanLocationOf(value);
                go({ type: 'kind', kind, ...(locationId ? { locationId } : {}) });
              }}
              onEssentials={() => history.replace(essentialsPath({ location: scanLocationOf(value) ?? null }))}
              onCameraAvailable={setCamera}
            />
          </div>
        ) : (
          entry && (
            <IonContent className="mp-add__content mp-desk-dialog__flow" scrollY>
              <Suspense fallback={null}>
                <AddFlow
                  key={`${value ?? ''}#${run}`}
                  entry={entry}
                  onLeave={close}
                  onClose={close}
                  onGo={(path) => history.replace(path)}
                  onScanNext={(into) => {
                    // "Scan next into Go-bag" keeps the bag (go-bag G 8.5 rule 3).
                    const bag = into ?? entry.locationId;
                    if (bag) history.replace(withParam(location, ADD_PARAM, `scan|location=${bag}`));
                    else go(null);
                  }}
                  // add-essentials.md E 9: the essentials dialog and the add steps swap in place.
                  onAddAnotherEssential={(bag) => history.replace(essentialsPath({ location: bag ?? null }))}
                  onNextEssential={(id, bag) => history.replace(addKindPath('item', { essential: id, location: bag ?? null }))}
                  onScanEssential={(id, bag) =>
                    history.replace(
                      withParam(location, ADD_PARAM, `scan|${bag ? `location=${bag}|` : ''}essential=${id}`),
                    )
                  }
                />
              </Suspense>
            </IonContent>
          )
        )}
        <div className="mp-desk-dialog__foot">
          <p className="mp-desk-dialog__note">{t('add.footer')}</p>
        </div>
      </div>
    </IonModal>
  );
}

/** `?dialog=essentials` (with `|location=<bag>`): the essentials picker (add-essentials.md E 9). */
export function EssentialsDialog() {
  const location = useLocation();
  const history = useHistory();
  const raw = new URLSearchParams(location.search).get(DIALOG_PARAM);
  const open = raw !== null && splitAddValue(raw).base === ESSENTIALS_DIALOG;
  const bagId = open && raw ? (splitAddValue(raw).extras.location ?? null) : null;
  const previous = usePreviousWithout(DIALOG_PARAM);
  const close = useCloseDialog(DIALOG_PARAM, previous);
  return (
    <IonModal
      isOpen={open}
      className="mp-desk-modal mp-desk-modal--essentials"
      backdropDismiss
      onDidDismiss={() => {
        const now = new URLSearchParams(window.location.search).get(DIALOG_PARAM);
        if (now !== null && splitAddValue(now).base === ESSENTIALS_DIALOG) close();
      }}
      aria-labelledby="mp-essentials-title"
    >
      {open && (
        <div className="mp-desk-dialog" data-testid="essentials-dialog">
          <Suspense fallback={null}>
            <EssentialsScreen
              desk={{ head: (title) => <DialogHead titleId="mp-essentials-title" title={title} onClose={close} /> }}
              bagId={bagId}
              onNavigate={(path) => history.replace(path)}
              onScope={(id) => history.replace(essentialsPath({ location: id }))}
              onNoLines={() => history.replace(withParam(withoutDialog(location), ADD_PARAM, 'item'))}
            />
          </Suspense>
        </div>
      )}
    </IonModal>
  );
}

function withoutDialog(location: { pathname: string; search: string }): { pathname: string; search: string } {
  const params = new URLSearchParams(location.search);
  params.delete(DIALOG_PARAM);
  const query = params.toString();
  return { pathname: location.pathname, search: query ? `?${query}` : '' };
}

export function KitReviewDialog() {
  const router = useIonRouter();
  const location = useLocation();
  const open = new URLSearchParams(location.search).get(DIALOG_PARAM) === KIT_REVIEW_DIALOG;
  const previous = usePreviousWithout(DIALOG_PARAM);
  const close = useCloseDialog(DIALOG_PARAM, previous);
  return (
    <IonModal
      isOpen={open}
      className="mp-desk-modal mp-desk-modal--kit"
      onDidDismiss={() => {
        if (new URLSearchParams(window.location.search).get(DIALOG_PARAM) === KIT_REVIEW_DIALOG) close();
      }}
    >
      {open && (
        <Suspense fallback={null}>
          <Embedded className="mp-embed--dialog">
            <KitReviewScreen
              onClose={close}
              onOpen={(route) => {
                router.push(route, 'none', 'replace');
              }}
            />
          </Embedded>
        </Suspense>
      )}
    </IonModal>
  );
}
