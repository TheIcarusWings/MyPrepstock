// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard tab (docs/architecture.md 19 T8): reads the live read models, hands them to
// DashboardView, and owns the navigation and the one write of this screen ("Start from the
// recommended checklist"). Everything works with no network: the only connectivity-aware part is
// the quiet Offline indicator (O1).
// Go-bags (docs/design/go-bag.md G 8.1): while a bag exists, the "At home | <bag>" switch shows
// under the title (desktop: in the header's end slot), At home counts home-counted batches with the
// "Includes 3 L in the Go-bag" notes, and a bag shows the bag view (a lazy chunk).
import { IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar, useIonRouter, useIonViewWillEnter } from '@ionic/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { meterNote, scopeParam, splitSignature, type BagContribution } from '../../../domain/bag';
import type { Id, Location, PetType } from '../../../domain/types';
import { withNamespaces } from '../../../i18n';
import { formatMass, formatNumber, formatVolume } from '../../../i18n/format';
import {
  addKindPath,
  essentialsPath,
  locationEditPath,
  NEW_BAG_PATH,
  resolveOverlayPath,
  ROUTES,
  scanPath,
  shoppingBoughtPath,
  shoppingPath,
} from '../../../routes';
import { useShoppingSummary } from '../../hooks/useShopping';
import { OfflineIndicator } from '../../components/OfflineIndicator';
import { ScopeControl } from '../../components/ScopeControl';
import { UndoToast } from '../../components/UndoToast';
import { Icon } from '../../components/Icon';
import { useCounts, useInventory } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import {
  useBagReadiness,
  useBags,
  useBagSplitDismissed,
  useDueList,
  useGapList,
  useHomeContribution,
  useReadiness,
} from '../../hooks/useReadiness';
import { useLayout } from '../../hooks/useLayout';
import { useInAppReminders } from '../../hooks/useReminders';
import { applyScopeQuery, useDashboardScope } from '../../hooks/useScope';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { inAppReminders } from '../reminders/inApp';
import { inventoryItemPath } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { locationName } from '../item/format';
import { DashboardIcon } from './DashboardIcons';
import { ADD_ROUTE, ESSENTIALS_ROUTE } from './destinations';
import { DashboardView, type DashboardData } from './DashboardView';
import { noteScanPath } from '../scan/scanPlace';
import './dashboard.css';
import './bag.css';

const BagView = lazy(() =>
  withNamespaces(['inventory'], () => import('./BagView')).then((m) => ({ default: m.BagView })),
);
const MoveSheet = lazy(() => withNamespaces(['settings'], () => import('../settings/MoveSheet')));

/** "Includes 3 L in the Go-bag" / "Includes 4.5 L in 2 bags" (G 3.3), or null. */
function notesOf(
  contributions: readonly BagContribution[],
  locations: readonly Location[],
  petTypes: readonly PetType[],
  t: (key: string, options?: Record<string, unknown>) => string,
): NonNullable<DashboardData['meterNotes']> {
  const nameOf = (id: Id | null) => {
    const l = locations.find((x) => x.id === id);
    return l ? locationName(l) : '';
  };
  const note = (resource: 'water' | 'food' | { petFood: PetType }, amount: (n: number) => string, key: string) => {
    const n = meterNote(contributions, resource);
    if (!n) return null;
    return n.bags === 1
      ? t(`meter.includesBag.${key}`, { amount: amount(n.amount), bag: nameOf(n.bagId) })
      : t(`meter.includesBags.${key}`, { amount: amount(n.amount), count: n.bags });
  };
  const petFood: Partial<Record<PetType, string | null>> = {};
  for (const type of petTypes) petFood[type] = note({ petFood: type }, formatMass, 'petFood');
  return { water: note('water', formatVolume, 'water'), food: note('food', (n) => formatNumber(n), 'food'), petFood };
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { t: td } = useTranslation('dashboard');
  const { t: tp } = useTranslation('presets');
  const mode = getAppMode();
  const router = useIonRouter();
  const ops = useOperations();

  const inventory = useInventory();
  const readiness = useReadiness();
  const gaps = useGapList();
  const due = useDueList();
  const counts = useCounts();
  const dueReminders = useInAppReminders();
  const today = useToday();
  const bags = useBags();
  const contributions = useHomeContribution();
  const dismissed = useBagSplitDismissed();
  const shopping = useShoppingSummary();
  const { notifications } = useServices();
  const desktop = useLayout() !== 'compact';
  const [moving, setMoving] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; groupId: Id } | null>(null);

  // `?scope=bag:<id>` (Kit review, a notification) selects a bag; a plain visit keeps the choice.
  const { search } = useLocation();
  useEffect(() => {
    applyScopeQuery('dashboard', search);
  }, [search]);
  useIonViewWillEnter(() => {
    applyScopeQuery('dashboard', window.location.search);
  });
  const [scope, setScope] = useDashboardScope(inventory?.locations);
  const hasBags = (bags?.length ?? 0) > 0;
  const bagId = hasBags && scope.kind === 'bag' ? scope.bagId : null;
  const bag = useBagReadiness(bagId);

  const data: DashboardData | undefined = useMemo(
    () =>
      inventory && readiness && gaps && due && counts
        ? {
            household: inventory.household,
            pets: inventory.pets,
            settings: inventory.settings,
            readiness,
            gaps,
            due,
            products: inventory.products,
            hasStock: counts.productsWithStock > 0,
            reminders: inAppReminders(dueReminders ?? [], inventory.products, inventory.batches, today, {
              expiring: ROUTES.expiring,
              kitReview: ROUTES.kitReview,
              item: inventoryItemPath,
            }),
            ...(contributions && contributions.length > 0
              ? {
                  meterNotes: notesOf(
                    contributions,
                    inventory.locations,
                    readiness.petFood.map((p) => p.petType),
                    td as unknown as (key: string, options?: Record<string, unknown>) => string,
                  ),
                }
              : {}),
            ...(shopping
              ? {
                  shopping: {
                    toBuy: shopping.toBuy,
                    basket: shopping.basket,
                    total: shopping.total,
                    gaps: shopping.gaps,
                    replace: shopping.replace,
                    essentials: shopping.essentials,
                    yours: shopping.yours,
                    mode: shopping.mode,
                    paths: { list: shoppingPath(), shop: shoppingPath({ mode: 'shop' }), bought: shoppingBoughtPath() },
                  },
                }
              : {}),
          }
        : undefined,
    [inventory, readiness, gaps, due, counts, dueReminders, today, contributions, td, shopping],
  );

  const essentialLabel = useCallback(
    (labelKey: string) => tp(labelKey as 'essentials.water.label'),
    [tp],
  );
  // A row that leads to another tab switches tabs, as the tab bar does: no page transition. A
  // forward push into another tab's stack left the Dashboard half slid in on the way back.
  // On desktop the add flow, scan and kit review are dialogs over this page (resolveOverlayPath).
  const onNavigate = useCallback(
    (to: string) => {
      const path = resolveOverlayPath(to);
      // "Scan into <bag>" scans into it for that scan only (scanPlace.ts).
      noteScanPath(path);
      router.push(path, path.startsWith(`${ROUTES.tabs}/`) ? 'none' : 'forward');
    },
    [router],
  );

  // add-essentials.md E 16 Q2: "Start from the recommended checklist" opens the picker; no
  // placeholder products are created any more (those that exist keep working).
  const onStartChecklist = useCallback(() => onNavigate(ESSENTIALS_ROUTE), [onNavigate]);

  const title = t('nav.dashboard');
  const selectedBag = bag ?? null;
  const editBag = () => selectedBag && router.push(`${locationEditPath(selectedBag.bag.id)}?from=dashboard`, 'none');
  const addButton = selectedBag ? (
    mode === 'md' ? (
      <button type="button" className="mp-dash-iconbtn" aria-label={td('bag.edit')} data-testid="nav-edit-bag" onClick={editBag}>
        <Icon name="pencil" size={22} />
      </button>
    ) : (
      <button type="button" className="mp-dash-textbtn" data-testid="nav-edit-bag" onClick={editBag}>
        {td('bag.edit')}
      </button>
    )
  ) : (
    <button
      type="button"
      className="mp-dash-iconbtn"
      aria-label={td('addManually.a11y')}
      data-testid="nav-add"
      onClick={() => router.push(ADD_ROUTE)}
    >
      <DashboardIcon name="plus" size={24} />
    </button>
  );
  const offline = (
    <OfflineIndicator label={td('offline.a11y')} iconSize={mode === 'md' ? 18 : 15} />
  );

  const scopeControl =
    hasBags && bags ? (
      <ScopeControl
        testId="dashboard-scope"
        className={desktop ? 'mp-scope-row--desk' : undefined}
        label={t('scope.a11y')}
        fixed={[{ value: 'home', label: t('scope.atHome') }]}
        bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: locationName(b) }))}
        value={scope.kind === 'bag' ? scopeParam(scope) : 'home'}
        onChange={(v) => setScope(v.startsWith('bag:') ? { kind: 'bag', bagId: v.slice(4) } : { kind: 'home' })}
        moreLabel={t('scope.bags')}
        pickTitle={t('scope.pick.title')}
        cancelLabel={t('actions.cancel')}
        trailing={
          <button
            type="button"
            className="mp-scope-add"
            aria-label={td('scope.addBag.a11y')}
            data-testid="scope-add-bag"
            onClick={() => router.push(`${NEW_BAG_PATH}&from=dashboard`, 'none')}
          >
            <DashboardIcon name="plus" size={22} />
          </button>
        }
      />
    ) : undefined;

  const bagView =
    selectedBag && inventory && due ? (
      <Suspense fallback={null}>
        <BagView
          data={{
            bag: selectedBag.bag,
            readiness: selectedBag.readiness,
            pets: inventory.pets,
            settings: inventory.settings,
            products: inventory.products,
            due: due.entries.filter((e) => e.batch.locationId === selectedBag.bag.id),
            itemCount: new Set(inventory.batches.filter((b) => b.locationId === selectedBag.bag.id).map((b) => b.productId)).size,
            splitDismissed:
              dismissed?.[selectedBag.bag.id] === splitSignature(selectedBag.bag, inventory.household),
          }}
          mode={mode}
          essentialLabel={essentialLabel}
          onNavigate={onNavigate}
          paths={{
            scanInto: scanPath(mode, { location: selectedBag.bag.id }),
            newBag: `${NEW_BAG_PATH}&from=dashboard`,
            noWeight: `${ROUTES.inventory}?scope=bag:${selectedBag.bag.id}&filter=noWeight`,
            inventory: `${ROUTES.inventory}?scope=bag:${selectedBag.bag.id}`,
            kitLine: (essentialId) => addKindPath('item', { location: selectedBag.bag.id, essential: essentialId }),
            picker: essentialsPath({ location: selectedBag.bag.id }),
          }}
          onDismissSplit={() =>
            void ops.dismissBagSplit(selectedBag.bag.id, splitSignature(selectedBag.bag, inventory.household)).catch(() => undefined)
          }
          onMove={() => setMoving(true)}
          desktop={desktop ? { onEdit: editBag } : undefined}
          shopping={{
            requested: shopping?.requestedBags.has(selectedBag.bag.id) ?? false,
            onRequest: () =>
              void ops.requestBagSupplies(selectedBag.bag.id).then(() =>
                setToast({ id: Date.now(), message: td('shopping.bagRequested'), groupId: '' }),
              ),
            onOpen: () => onNavigate(shoppingPath({ scope: `bag:${selectedBag.bag.id}` })),
          }}
        />
      </Suspense>
    ) : undefined;

  const view = data && (
    <DashboardView
      data={data}
      mode={mode}
      essentialLabel={essentialLabel}
      onNavigate={onNavigate}
      onStartChecklist={onStartChecklist}
      checklist="idle"
      onDismissReminder={(key) => void notifications.dismissInApp(key).catch(() => undefined)}
      desktopTitle={desktop ? title : undefined}
      scope={scopeControl}
      bagView={bagView}
    />
  );

  const overlays = (
    <>
      {moving && selectedBag && (
        <Suspense fallback={null}>
          <MoveSheet
            bagId={selectedBag.bag.id}
            onClose={() => setMoving(false)}
            onMoved={(groupId, count, into) => {
              setMoving(false);
              const place = inventory?.locations.find((l) => l.id === into);
              setToast({
                id: Date.now(),
                groupId,
                message: t('bag.moved', { count, bag: place ? locationName(place) : '' }),
              });
            }}
          />
        </Suspense>
      )}
      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.groupId ? t('actions.undo') : undefined}
          onAction={
            toast.groupId
              ? () => {
                  void ops.undo(toast.groupId).catch(() => undefined);
                  setToast(null);
                }
              : undefined
          }
          onDismiss={() => setToast(null)}
        />
      )}
    </>
  );

  if (desktop) {
    // docs/design/desktop-web.md §3.6, §4.1: the title is in the content; the sidebar adds items.
    return (
      <IonPage data-testid="page-dashboard" className="mp-desk-page">
        <IonContent>{view}</IonContent>
        {overlays}
      </IonPage>
    );
  }

  return (
    <IonPage data-testid="page-dashboard">
      <IonHeader translucent className="mp-dash-header ion-no-border">
        <IonToolbar className="mp-dash-toolbar">
          {mode === 'ios' && (
            <IonButtons slot="start">
              <span className="mp-dash-bar">{offline}</span>
            </IonButtons>
          )}
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            {mode === 'md' && <span className="mp-dash-bar">{offline}</span>}
            {addButton}
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen={mode === 'ios'}>
        {mode === 'ios' && (
          <IonHeader collapse="condense">
            <IonToolbar className="mp-dash-toolbar mp-dash-largetitle">
              <IonTitle size="large">{title}</IonTitle>
            </IonToolbar>
          </IonHeader>
        )}
        {view}
      </IonContent>
      {overlays}
    </IonPage>
  );
}
