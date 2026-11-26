// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard tab (docs/architecture.md 19 T8): reads the live read models, hands them to
// DashboardView, and owns the navigation and the one write of this screen ("Start from the
// recommended checklist"). Everything works with no network: the only connectivity-aware part is
// the quiet Offline indicator (O1).
import { IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar, useIonRouter } from '@ionic/react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreset } from '../../../presets';
import { resolveOverlayPath, ROUTES } from '../../../routes';
import { OfflineIndicator } from '../../components/OfflineIndicator';
import { useCounts, useInventory } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { useDueList, useGapList, useReadiness } from '../../hooks/useReadiness';
import { useLayout } from '../../hooks/useLayout';
import { useInAppReminders } from '../../hooks/useReminders';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { inAppReminders } from '../reminders/inApp';
import { inventoryItemPath } from '../../../routes';
import { getAppMode } from '../../theme/mode';
import { startFromChecklist } from './checklist';
import { DashboardIcon } from './DashboardIcons';
import { ADD_ROUTE, CHECKLIST_ROUTE } from './destinations';
import { DashboardView, type DashboardData } from './DashboardView';
import './dashboard.css';

export function DashboardPage() {
  const { t } = useTranslation();
  const { t: td } = useTranslation('dashboard');
  const { t: tp } = useTranslation('presets');
  const mode = getAppMode();
  const router = useIonRouter();
  const repositories = useRepositories();

  const inventory = useInventory();
  const readiness = useReadiness();
  const gaps = useGapList();
  const due = useDueList();
  const counts = useCounts();
  const dueReminders = useInAppReminders();
  const today = useToday();
  const { notifications } = useServices();
  const desktop = useLayout() !== 'compact';
  const [checklist, setChecklist] = useState<'idle' | 'working' | 'failed'>('idle');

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
          }
        : undefined,
    [inventory, readiness, gaps, due, counts, dueReminders, today],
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
      router.push(path, path.startsWith(`${ROUTES.tabs}/`) ? 'none' : 'forward');
    },
    [router],
  );

  const onStartChecklist = useCallback(async () => {
    if (!inventory) return;
    setChecklist('working');
    try {
      await startFromChecklist(
        repositories.products,
        getPreset(inventory.settings.countryPresetId).essentials,
        inventory.products,
        (item) => essentialLabel(item.labelKey),
      );
      setChecklist('idle');
      onNavigate(CHECKLIST_ROUTE);
    } catch {
      setChecklist('failed');
    }
  }, [inventory, repositories, essentialLabel, onNavigate]);

  const title = t('nav.dashboard');
  const addButton = (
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

  const view = data && (
    <DashboardView
      data={data}
      mode={mode}
      essentialLabel={essentialLabel}
      onNavigate={onNavigate}
      onStartChecklist={() => void onStartChecklist()}
      checklist={checklist}
      onDismissReminder={(key) => void notifications.dismissInApp(key).catch(() => undefined)}
      desktopTitle={desktop ? title : undefined}
    />
  );

  if (desktop) {
    // docs/design/desktop-web.md §3.6, §4.1: the title is in the content; the sidebar adds items.
    return (
      <IonPage data-testid="page-dashboard" className="mp-desk-page">
        <IonContent>{view}</IonContent>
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
    </IonPage>
  );
}
