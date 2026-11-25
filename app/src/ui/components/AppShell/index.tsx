// SPDX-License-Identifier: GPL-3.0-only
// AppShell: the one place that decides the platform navigation structure (docs/architecture.md 11.5
// and 12.3).
//   iOS mode: tab bar, Dashboard / Inventory / Scan (centre) / Expiring / Settings.
//   md mode:  four-destination navigation bar (no Scan) plus an extended "Scan" FAB on Dashboard and
//             Inventory; Scan opens as a full-screen page at /scan.
import {
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  useIonRouter,
} from '@ionic/react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Redirect, Route, useHistory, useLocation } from 'react-router-dom';
import { withNamespaces } from '../../../i18n';
import { ROUTES } from '../../../routes';
import { DashboardPage } from '../../pages/dashboard/DashboardPage';
import { ExpiringPage } from '../../pages/expiring/ExpiringPage';
import { InventoryPage } from '../../pages/inventory/InventoryPage';
import { ScanPage } from '../../pages/scan/ScanPage';
import { useSettings } from '../../hooks/useInventory';
import { useServices } from '../../hooks/useServices';
import { useDueList } from '../../hooks/useReadiness';
import { getAppMode } from '../../theme/mode';
import { Icon, type IconName } from '../Icon';
import { decideBack, topIonicOverlay } from './back';
import { ScanStatusBar } from './statusBar';
import './AppShell.css';

// Item detail is a lazy chunk (docs/architecture.md 18.1: initial JS budget).
const ItemPage = lazy(() =>
  withNamespaces(['item', 'inventory'], () => import('../../pages/item/ItemPage')),
);

// The add flow is a lazy chunk with its own strings, loaded on first use (docs/architecture.md 18.1).
// It brings the reminder ask (`reminders` strings) with it (docs/architecture.md 10.3.5).
const AddPage = lazy(() =>
  withNamespaces(['add', 'reminders'], () => import('../../pages/add/AddPage')),
);

// The Kit review is a modal over the current tab, so its own chunk (docs/architecture.md 11.5, 18.1).
const KitReviewPage = lazy(() =>
  withNamespaces(['kitReview', 'inventory'], () => import('../../pages/kitReview/KitReviewPage')),
);

// Settings is a lazy chunk too (it brings the onboarding editors with it): `onboarding` strings load with it.
const loadSettings = () =>
  withNamespaces(['settings', 'onboarding', 'reminders', 'pdf'], () => import('../../pages/settings'));
const SettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.SettingsPage })));
const HouseholdSettingsPage = lazy(() =>
  loadSettings().then((m) => ({ default: m.HouseholdSettingsPage })),
);
const TargetsSettingsPage = lazy(() =>
  loadSettings().then((m) => ({ default: m.TargetsSettingsPage })),
);
const CategoriesPage = lazy(() => loadSettings().then((m) => ({ default: m.CategoriesPage })));
const LocationsPage = lazy(() => loadSettings().then((m) => ({ default: m.LocationsPage })));
const RemindersPage = lazy(() => loadSettings().then((m) => ({ default: m.RemindersPage })));
const AboutPage = lazy(() => loadSettings().then((m) => ({ default: m.AboutPage })));
const PrintPage = lazy(() => loadSettings().then((m) => ({ default: m.PrintPage })));

// Export and import is its own chunk with its own strings (docs/architecture.md 18.1, 19 T18).
const ExportImportPage = lazy(() =>
  withNamespaces(['exportImport', 'settings'], () => import('../../pages/exportImport')).then((m) => ({
    default: m.ExportImportPage,
  })),
);

const lazyRoute = (page: JSX.Element) => () => <Suspense fallback={null}>{page}</Suspense>;

interface TabSpec {
  tab: string;
  href: string;
  icon: IconName;
  labelKey: 'nav.dashboard' | 'nav.inventory' | 'nav.scan' | 'nav.expiring' | 'nav.settings';
  /**
   * The bar's visible label (T20): a separate key so a translator can give a short word where the
   * full name crowds five tabs at 360 px (German "Einstellungen"). The full name stays the
   * accessible name.
   */
  shortKey:
    | 'nav.tabShort.dashboard'
    | 'nav.tabShort.inventory'
    | 'nav.tabShort.scan'
    | 'nav.tabShort.expiring'
    | 'nav.tabShort.settings';
}

// Onboarding is used once per install, so its three pages are their own chunk (docs/architecture.md 18.1).
const loadOnboarding = () => withNamespaces(['onboarding'], () => import('../../pages/onboarding'));
const WelcomePage = lazy(() => loadOnboarding().then((m) => ({ default: m.WelcomePage })));
const HouseholdPage = lazy(() => loadOnboarding().then((m) => ({ default: m.HouseholdPage })));
const PreferencesPage = lazy(() => loadOnboarding().then((m) => ({ default: m.PreferencesPage })));

const TABS: readonly TabSpec[] = [
  { tab: 'dashboard', href: ROUTES.dashboard, icon: 'dashboard', labelKey: 'nav.dashboard', shortKey: 'nav.tabShort.dashboard' },
  { tab: 'inventory', href: ROUTES.inventory, icon: 'inventory', labelKey: 'nav.inventory', shortKey: 'nav.tabShort.inventory' },
  { tab: 'scan', href: ROUTES.scanTab, icon: 'scan', labelKey: 'nav.scan', shortKey: 'nav.tabShort.scan' },
  { tab: 'expiring', href: ROUTES.expiring, icon: 'expiring', labelKey: 'nav.expiring', shortKey: 'nav.tabShort.expiring' },
  { tab: 'settings', href: ROUTES.settings, icon: 'settings', labelKey: 'nav.settings', shortKey: 'nav.tabShort.settings' },
];

/** The extended Scan button of the Android layout: only on the Dashboard and Inventory roots. */
function ScanFab() {
  const { t } = useTranslation();
  const location = useLocation();
  const history = useHistory();
  const visible = location.pathname === ROUTES.dashboard || location.pathname === ROUTES.inventory;
  if (!visible) return null;
  return (
    <button
      type="button"
      className="mp-fab"
      data-testid="scan-fab"
      onClick={() => history.push(ROUTES.scanFull)}
    >
      <Icon name="scan" />
      <span>{t('nav.scan')}</span>
    </button>
  );
}

function TabsLayout({ mode }: { mode: 'ios' | 'md' }) {
  const { t } = useTranslation();
  // Tab badge of Expiring: expired + within the smallest threshold, unsnoozed; hidden at 0 (§8.4).
  const badge = useDueList()?.summary.badge ?? 0;
  // md has no Scan destination: it is the FAB.
  const tabs = mode === 'ios' ? TABS : TABS.filter((tab) => tab.tab !== 'scan');
  return (
    <>
      <IonTabs>
        <IonRouterOutlet>
          <Route exact path={ROUTES.dashboard} component={DashboardPage} />
          <Route exact path={ROUTES.inventory} component={InventoryPage} />
          <Route
            exact
            path={ROUTES.inventoryItem}
            render={() => (
              <Suspense fallback={null}>
                <ItemPage />
              </Suspense>
            )}
          />
          <Route exact path={ROUTES.scanTab} component={ScanPage} />
          <Route exact path={ROUTES.expiring} component={ExpiringPage} />
          <Route exact path={ROUTES.settings} render={lazyRoute(<SettingsPage />)} />
          <Route
            exact
            path={ROUTES.settingsHousehold}
            render={lazyRoute(<HouseholdSettingsPage />)}
          />
          <Route exact path={ROUTES.settingsTargets} render={lazyRoute(<TargetsSettingsPage />)} />
          <Route exact path={ROUTES.settingsCategories} render={lazyRoute(<CategoriesPage />)} />
          <Route exact path={ROUTES.settingsLocations} render={lazyRoute(<LocationsPage />)} />
          <Route exact path={ROUTES.settingsReminders} render={lazyRoute(<RemindersPage />)} />
          <Route exact path={ROUTES.settingsAbout} render={lazyRoute(<AboutPage />)} />
          <Route exact path={ROUTES.settingsData} render={lazyRoute(<ExportImportPage />)} />
          <Route exact path={ROUTES.settingsPrint} render={lazyRoute(<PrintPage />)} />
          <Redirect exact from={ROUTES.tabs} to={ROUTES.home} />
        </IonRouterOutlet>
        <IonTabBar
          slot="bottom"
          aria-label={t('nav.main.a11y')}
          data-testid={mode === 'ios' ? 'tab-bar' : 'nav-bar'}
        >
          {tabs.map(({ tab, href, icon, labelKey, shortKey }) => (
            <IonTabButton
              key={tab}
              tab={tab}
              href={href}
              data-testid={`tab-${tab}`}
              aria-label={
                tab === 'expiring' && badge > 0
                  ? `${t(labelKey)}, ${t('nav.expiringBadge', { count: badge })}`
                  : t(labelKey)
              }
            >
              <span className={`mp-tab-icon${tab === 'scan' ? ' mp-tab-icon--scan' : ''}`}>
                <Icon name={icon} />
                {tab === 'expiring' && badge > 0 && (
                  <em className="mp-tab-badge" data-testid="expiring-badge">
                    {badge}
                    <span className="mp-sr-only">{t('nav.expiringBadge', { count: badge })}</span>
                  </em>
                )}
              </span>
              <IonLabel aria-hidden="true">{t(shortKey)}</IonLabel>
            </IonTabButton>
          ))}
        </IonTabBar>
      </IonTabs>
      {mode === 'md' && <ScanFab />}
    </>
  );
}

/**
 * A tapped notification opens its screen (docs/architecture.md 10.3.1 rule 4): Expiring, an item,
 * or the Kit review. Taps are held until onboarding is completed, when there is somewhere to go.
 */
function NotificationRoutes({ enabled }: { enabled: boolean }) {
  const { notifications } = useServices();
  const history = useHistory();
  useEffect(() => {
    if (!enabled) return undefined;
    return notifications.onOpen((route) => history.push(route));
  }, [enabled, notifications, history]);
  return null;
}

/**
 * The shell's Android back handler (back.ts): registered first, so it runs after every sheet and
 * the add flow have declined the press. Returning false lets the platform minimise the app.
 */
function BackButton() {
  const { platform } = useServices();
  const router = useIonRouter();
  const location = useLocation();
  const latest = useRef({ router, path: location.pathname });
  latest.current = { router, path: location.pathname };
  useEffect(
    () =>
      platform.onBackButton(() => {
        const { router: r, path } = latest.current;
        const overlay = topIonicOverlay();
        switch (decideBack({ overlayOpen: overlay !== null, path, canGoBack: r.canGoBack() })) {
          case 'closeOverlay':
            void overlay?.dismiss(undefined, 'cancel');
            return true;
          case 'goBack':
            r.goBack();
            return true;
          case 'toDashboard':
            r.push(ROUTES.dashboard, 'back', 'replace');
            return true;
          case 'exit':
            return false;
        }
      }),
    [platform],
  );
  return null;
}

/**
 * `home` is where `/` goes, decided by the start-up gate (docs/architecture.md 11.4 step 6):
 * Welcome while onboarding is not completed, else the Dashboard.
 *
 * The tab routes and the Scan page are closed until onboarding is completed: a deep link to them
 * redirects to Welcome (§11.5). Once it is completed, the onboarding routes lead to the Dashboard.
 *
 * The gate is the only thing that moves to Welcome after "Delete all data": that page resets the
 * stored row and does not navigate, so exactly one navigation happens (two to the same route could
 * mount two Welcome pages in the outlet).
 */
export function AppShell({ home = ROUTES.home }: { home?: string }) {
  const mode = getAppMode();
  const settings = useSettings();
  // Set by Finish before the live settings query has delivered the completed row.
  const [finished, setFinished] = useState(false);
  const bootCompleted = home !== ROUTES.welcome;
  // The stored row once it has loaded, else what the start-up gate decided.
  const storedCompleted = settings ? settings.onboardingCompletedAt !== null : bootCompleted;
  const completed = finished || storedCompleted;
  // "Delete all data" empties the settings row again: Finish no longer counts, and Welcome opens.
  const wasStored = useRef(false);
  useEffect(() => {
    if (storedCompleted) wasStored.current = true;
    else if (settings && wasStored.current) {
      wasStored.current = false;
      setFinished(false);
    }
  }, [storedCompleted, settings]);
  const onboarding = (page: JSX.Element) => () =>
    storedCompleted ? <Redirect to={ROUTES.home} /> : <Suspense fallback={null}>{page}</Suspense>;
  const gated = (page: () => JSX.Element) => () =>
    completed ? page() : <Redirect to={ROUTES.welcome} />;
  return (
    <>
      <BackButton />
      <ScanStatusBar />
      <NotificationRoutes enabled={completed} />
      <IonRouterOutlet>
        <Route
          path={ROUTES.tabs}
          render={gated(() => (
            <TabsLayout mode={mode} />
          ))}
        />
        <Route exact path={ROUTES.welcome} render={onboarding(<WelcomePage />)} />
        <Route exact path={ROUTES.onboardingHousehold} render={onboarding(<HouseholdPage />)} />
        <Route
          exact
          path={ROUTES.onboardingPreferences}
          render={onboarding(<PreferencesPage onFinished={() => setFinished(true)} />)}
        />
        <Route
          exact
          path={ROUTES.scanFull}
          render={gated(() => (mode === 'md' ? <ScanPage /> : <Redirect to={ROUTES.scanTab} />))}
        />
        {/* The add flow: a page over the current tab (docs/architecture.md 11.5). */}
        <Route
          exact
          path={ROUTES.add}
          render={gated(() => (
            <Suspense fallback={null}>
              <AddPage />
            </Suspense>
          ))}
        />
        <Route
          exact
          path={ROUTES.kitReview}
          render={gated(() => (
            <Suspense fallback={null}>
              <KitReviewPage />
            </Suspense>
          ))}
        />
        <Route exact path="/" render={() => <Redirect to={home} />} />
      </IonRouterOutlet>
    </>
  );
}
