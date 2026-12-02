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
import { Redirect, Route, useHistory, useLocation, useParams } from 'react-router-dom';
import { withNamespaces } from '../../../i18n';
import { inventoryItemPath, resolveOverlayPath, ROUTES, setOverlayHost } from '../../../routes';
import { DashboardPage } from '../../pages/dashboard/DashboardPage';
import { ExpiringPage } from '../../pages/expiring/ExpiringPage';
import { InventoryPage } from '../../pages/inventory/InventoryPage';
import { ScanPage } from '../../pages/scan/ScanPage';
import { useSettings } from '../../hooks/useInventory';
import { useServices } from '../../hooks/useServices';
import { useDueList } from '../../hooks/useReadiness';
import { isMasterDetail, isNativeBuild, LayoutProvider, useLayout, type Layout } from '../../hooks/useLayout';
import { getAppMode } from '../../theme/mode';
import { Icon, type IconName } from '../Icon';
import { decideBack, topIonicOverlay } from './back';
import { ScanStatusBar } from './statusBar';
import './AppShell.css';
import '../../theme/layout.css';

// Item detail is a lazy chunk (docs/architecture.md 18.1: initial JS budget).
const ItemPage = lazy(() =>
  withNamespaces(['item', 'inventory', 'add'], () => import('../../pages/item/ItemPage')),
);

// The add flow is a lazy chunk with its own strings, loaded on first use (docs/architecture.md 18.1).
// It brings the reminder ask (`reminders` strings) with it (docs/architecture.md 10.3.5).
const AddPage = lazy(() =>
  withNamespaces(['add', 'reminders', 'essentials', 'shopping'], () => import('../../pages/add/AddPage')),
);

// The essentials picker (docs/design/add-essentials.md E 4): a lazy chunk with its strings.
const EssentialsPage = lazy(() =>
  withNamespaces(['essentials'], () => import('../../pages/essentials/EssentialsPage')),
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
const LocationEditPage = lazy(() => loadSettings().then((m) => ({ default: m.LocationEditPage })));
const RemindersPage = lazy(() => loadSettings().then((m) => ({ default: m.RemindersPage })));
const AboutPage = lazy(() => loadSettings().then((m) => ({ default: m.AboutPage })));
const PrintPage = lazy(() => loadSettings().then((m) => ({ default: m.PrintPage })));

// The shopping list (docs/design/shopping-list.md SL 4, SL 13): its own chunk with its strings.
const loadShopping = () => withNamespaces(['shopping', 'essentials'], () => import('../../pages/shopping'));
const ShoppingPage = lazy(() => loadShopping().then((m) => ({ default: m.ShoppingPage })));
const BoughtPage = lazy(() => loadShopping().then((m) => ({ default: m.BoughtPage })));
const ShoppingDesk = lazy(() => loadShopping().then((m) => ({ default: m.ShoppingDesk })));

// Export and import is its own chunk with its own strings (docs/architecture.md 18.1, 19 T18).
const ExportImportPage = lazy(() =>
  withNamespaces(['exportImport', 'settings'], () => import('../../pages/exportImport')).then((m) => ({
    default: m.ExportImportPage,
  })),
);

const lazyRoute = (page: JSX.Element) => () => <Suspense fallback={null}>{page}</Suspense>;

// The desktop web layout (docs/design/desktop-web.md §12 rule 2): one lazy chunk with its own
// strings, requested only while the layout is not compact on the web. Phones and native builds
// never load it.
const loadDesktop = () =>
  withNamespaces(['desktop', 'inventory', 'expiring'], () => import('../../desktop/desktopLayout'));
const DesktopChrome = lazy(() => loadDesktop().then((m) => ({ default: m.DesktopChrome })));
const InventoryDesk = lazy(() => loadDesktop().then((m) => ({ default: m.InventoryDesk })));
const ExpiringDesk = lazy(() => loadDesktop().then((m) => ({ default: m.ExpiringDesk })));
const SettingsDesk = lazy(() =>
  withNamespaces(['settings', 'onboarding', 'reminders', 'pdf'], loadDesktop).then((m) => ({
    default: m.SettingsDesk,
  })),
);

/**
 * `/tabs/expiring/:batchId` is a desktop selection (§5.1). On the phone layout it opens the item of
 * that batch, or the Expiring list when the batch is gone.
 */
function ExpiringBatchRedirect() {
  const { batchId } = useParams<{ batchId: string }>();
  const due = useDueList();
  if (!due) return null;
  const entry = due.entries.find((e) => e.batch.id === batchId);
  return <Redirect to={entry ? inventoryItemPath(entry.product.id) : ROUTES.expiring} />;
}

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

/**
 * The tab routes of the phone layout (also `medium` on the web), as today. Ionic's outlet walks its
 * children with `React.Children`, so the routes are an array without `false` holes. On the web,
 * `desktop` turns the Scan tab into the add dialog and two desktop-only URLs redirect (§5.1).
 */
function stackRoutes(desktop: boolean, web: boolean): JSX.Element[] {
  const routes = [
    <Route key="dashboard" exact path={ROUTES.dashboard} component={DashboardPage} />,
    <Route key="inventory" exact path={ROUTES.inventory} component={InventoryPage} />,
    <Route
      key="item"
      exact
      path={ROUTES.inventoryItem}
      render={() => (
        <Suspense fallback={null}>
          <ItemPage />
        </Suspense>
      )}
    />,
    desktop ? (
      <Route
        key="scan"
        exact
        path={ROUTES.scanTab}
        render={() => <Redirect to={resolveOverlayPath(ROUTES.scanTab)} />}
      />
    ) : (
      <Route key="scan" exact path={ROUTES.scanTab} component={ScanPage} />
    ),
    <Route key="expiring" exact path={ROUTES.expiring} component={ExpiringPage} />,
    <Route key="settings" exact path={ROUTES.settings} render={lazyRoute(<SettingsPage />)} />,
    <Route
      key="household"
      exact
      path={ROUTES.settingsHousehold}
      render={lazyRoute(<HouseholdSettingsPage />)}
    />,
    <Route key="targets" exact path={ROUTES.settingsTargets} render={lazyRoute(<TargetsSettingsPage />)} />,
    <Route key="categories" exact path={ROUTES.settingsCategories} render={lazyRoute(<CategoriesPage />)} />,
    <Route key="locations" exact path={ROUTES.settingsLocations} render={lazyRoute(<LocationsPage />)} />,
    <Route key="location" exact path={ROUTES.settingsLocation} render={lazyRoute(<LocationEditPage />)} />,
    <Route key="reminders" exact path={ROUTES.settingsReminders} render={lazyRoute(<RemindersPage />)} />,
    <Route key="about" exact path={ROUTES.settingsAbout} render={lazyRoute(<AboutPage />)} />,
    <Route key="data" exact path={ROUTES.settingsData} render={lazyRoute(<ExportImportPage />)} />,
    <Route key="print" exact path={ROUTES.settingsPrint} render={lazyRoute(<PrintPage />)} />,
    // The shopping list as a section (the medium web layout); on the phone layout it is the page.
    <Route
      key="shopping"
      exact
      path={ROUTES.shoppingDesk}
      render={() => (desktop ? lazyRoute(<ShoppingPage />)() : <Redirect to={`${ROUTES.shopping}${window.location.search}`} />)}
    />,
    <Route
      key="shoppingBought"
      exact
      path={ROUTES.shoppingDeskBought}
      render={() => (desktop ? lazyRoute(<BoughtPage />)() : <Redirect to={ROUTES.shoppingBought} />)}
    />,
  ];
  if (web) {
    routes.push(
      <Route key="batch" exact path={ROUTES.expiringBatch} component={ExpiringBatchRedirect} />,
      <Route key="general" exact path={ROUTES.settingsGeneral} render={() => <Redirect to={ROUTES.settings} />} />,
      <Route key="privacy" exact path={ROUTES.settingsPrivacy} render={() => <Redirect to={ROUTES.settings} />} />,
    );
  }
  routes.push(<Redirect key="tabs" exact from={ROUTES.tabs} to={ROUTES.home} />);
  return routes;
}

/**
 * The master–detail routes (`expanded`, `wide`; §5.2 rule 1): one page per screen, matched without
 * a parameter, so a new selection keeps the same page (and its table and scroll position) mounted.
 */
function splitRoutes(): JSX.Element[] {
  return [
    <Route key="dashboard" exact path={ROUTES.dashboard} component={DashboardPage} />,
    <Route key="inventory" path={ROUTES.inventory} render={lazyRoute(<InventoryDesk />)} />,
    <Route
      key="scan"
      exact
      path={ROUTES.scanTab}
      render={() => <Redirect to={resolveOverlayPath(ROUTES.scanTab)} />}
    />,
    <Route key="expiring" path={ROUTES.expiring} render={lazyRoute(<ExpiringDesk />)} />,
    <Route key="shopping" path={ROUTES.shoppingDesk} render={lazyRoute(<ShoppingDesk />)} />,
    <Route key="settings" path={ROUTES.settings} render={lazyRoute(<SettingsDesk />)} />,
    <Redirect key="tabs" exact from={ROUTES.tabs} to={ROUTES.home} />,
  ];
}

function TabsLayout({ mode, layout, web }: { mode: 'ios' | 'md'; layout: Layout; web: boolean }) {
  const { t } = useTranslation();
  // Tab badge of Expiring: expired + within the smallest threshold, unsnoozed; hidden at 0 (§8.4).
  const badge = useDueList()?.summary.badge ?? 0;
  // md has no Scan destination: it is the FAB.
  const tabs = mode === 'ios' ? TABS : TABS.filter((tab) => tab.tab !== 'scan');
  // The desktop web layout (docs/design/desktop-web.md); never on a native build (useLayout).
  const desktop = layout !== 'compact';
  const split = isMasterDetail(layout);
  return (
    <>
      {desktop && (
        <Suspense fallback={null}>
          <DesktopChrome layout={layout} badge={badge} />
        </Suspense>
      )}
      {/* Crossing 1024 px swaps the route set (§5.2 rule 1): the outlet is remounted, and the
          pages restore their state from the URL. */}
      <IonTabs key={split ? 'split' : 'stack'} className="mp-tabs">
        <IonRouterOutlet>{split ? splitRoutes() : stackRoutes(desktop, web)}</IonRouterOutlet>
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
      {mode === 'md' && !desktop && <ScanFab />}
    </>
  );
}

/**
 * On the desktop web layout the add flow, scan and kit review are dialogs over the current tab path
 * (§5.2 rule 4): routes.ts resolves their paths against the last tab path seen here.
 */
function OverlayHost({ desktop }: { desktop: boolean }) {
  const location = useLocation();
  const last = useRef<{ pathname: string; search: string }>({ pathname: ROUTES.home, search: '' });
  const { pathname, search } = location;
  useEffect(() => {
    if (pathname.startsWith(`${ROUTES.tabs}/`) && pathname !== ROUTES.scanTab) last.current = { pathname, search };
  }, [pathname, search]);
  useEffect(() => {
    if (!desktop) return undefined;
    setOverlayHost(() => last.current);
    return () => setOverlayHost(null);
  }, [desktop]);
  return null;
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
    return notifications.onOpen((route) => history.push(resolveOverlayPath(route)));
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
  return (
    <LayoutProvider>
      <Shell home={home} />
    </LayoutProvider>
  );
}

function Shell({ home }: { home: string }) {
  const mode = getAppMode();
  const { platform } = useServices();
  const web = !isNativeBuild(platform.platform);
  const layout = useLayout();
  const desktop = layout !== 'compact';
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
      {web && <OverlayHost desktop={desktop} />}
      <IonRouterOutlet>
        <Route
          path={ROUTES.tabs}
          render={gated(() => (
            <TabsLayout mode={mode} layout={layout} web={web} />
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
          render={gated(() =>
            desktop ? (
              <Redirect to={resolveOverlayPath(ROUTES.scanFull)} />
            ) : mode === 'md' ? (
              <ScanPage />
            ) : (
              <Redirect to={ROUTES.scanTab} />
            ),
          )}
        />
        {/* The add flow: a page over the current tab (docs/architecture.md 11.5). */}
        <Route
          exact
          path={ROUTES.add}
          render={gated(() =>
            desktop ? (
              <Redirect to={resolveOverlayPath(`${ROUTES.add}${window.location.search}`)} />
            ) : (
              <Suspense fallback={null}>
                <AddPage />
              </Suspense>
            ),
          )}
        />
        <Route
          exact
          path={ROUTES.essentials}
          render={gated(() =>
            desktop ? (
              <Redirect to={resolveOverlayPath(`${ROUTES.essentials}${window.location.search}`)} />
            ) : (
              <Suspense fallback={null}>
                <EssentialsPage />
              </Suspense>
            ),
          )}
        />
        {/* The shopping list (SL 4): a page over the current tab; on desktop, the sidebar section. */}
        <Route
          exact
          path={ROUTES.shopping}
          render={gated(() =>
            desktop ? (
              <Redirect to={`${ROUTES.shoppingDesk}${window.location.search}`} />
            ) : (
              <Suspense fallback={null}>
                <ShoppingPage />
              </Suspense>
            ),
          )}
        />
        <Route
          exact
          path={ROUTES.shoppingBought}
          render={gated(() =>
            desktop ? (
              <Redirect to={ROUTES.shoppingDeskBought} />
            ) : (
              <Suspense fallback={null}>
                <BoughtPage />
              </Suspense>
            ),
          )}
        />
        <Route
          exact
          path={ROUTES.kitReview}
          render={gated(() =>
            desktop ? (
              <Redirect to={resolveOverlayPath(ROUTES.kitReview)} />
            ) : (
              <Suspense fallback={null}>
                <KitReviewPage />
              </Suspense>
            ),
          )}
        />
        <Route exact path="/" render={() => <Redirect to={home} />} />
      </IonRouterOutlet>
    </>
  );
}
