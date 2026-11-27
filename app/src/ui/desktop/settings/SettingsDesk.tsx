// SPDX-License-Identifier: GPL-3.0-only
// Settings on desktop (docs/design/desktop-web.md §4.5, artboard 41): the grouped section list and
// the selected section side by side. Each section is the existing Settings page of its route,
// rendered in the right pane; `general` and `privacy` show the rows that are inline on the phone's
// Settings root. `/tabs/settings` opens Household (replace).
import { IonPage, useIonRouter } from '@ionic/react';
import { lazy, Suspense, useEffect, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory, useLocation } from 'react-router-dom';
import { withNamespaces } from '../../../i18n';
import { formatList } from '../../../i18n/format';
import { ROUTES } from '../../../routes';
import { useCategories, useHousehold, useLocations, usePets, useSettings } from '../../hooks/useInventory';
import { Embedded } from '../Embedded';
import { ShortcutsSwitch } from '../ShortcutsDialog';
import { selectedId } from '../selection';

const loadSettings = () =>
  withNamespaces(['settings', 'onboarding', 'reminders', 'pdf'], () => import('../../pages/settings'));
const SettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.SettingsPage })));
const HouseholdSettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.HouseholdSettingsPage })));
const TargetsSettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.TargetsSettingsPage })));
const CategoriesPage = lazy(() => loadSettings().then((m) => ({ default: m.CategoriesPage })));
const LocationsPage = lazy(() => loadSettings().then((m) => ({ default: m.LocationsPage })));
const LocationEditPage = lazy(() => loadSettings().then((m) => ({ default: m.LocationEditPage })));
const RemindersPage = lazy(() => loadSettings().then((m) => ({ default: m.RemindersPage })));
const AboutPage = lazy(() => loadSettings().then((m) => ({ default: m.AboutPage })));
const PrintPage = lazy(() => loadSettings().then((m) => ({ default: m.PrintPage })));
const ExportImportPage = lazy(() =>
  withNamespaces(['exportImport', 'settings'], () => import('../../pages/exportImport')).then((m) => ({
    default: m.ExportImportPage,
  })),
);

export type SettingsSection =
  | 'household'
  | 'targets'
  | 'categories'
  | 'locations'
  | 'reminders'
  | 'data'
  | 'print'
  | 'general'
  | 'privacy'
  | 'about';

export const SECTIONS: readonly SettingsSection[] = [
  'household',
  'targets',
  'categories',
  'locations',
  'reminders',
  'data',
  'print',
  'general',
  'privacy',
  'about',
];

export function isSection(value: string | null): value is SettingsSection {
  return value !== null && (SECTIONS as readonly string[]).includes(value);
}

function ShortcutsRow() {
  const { t } = useTranslation('desktop');
  return (
    <>
      <h2 className="mp-onb-sec">{t('shortcuts.title')}</h2>
      <div className="mp-onb-grp">
        <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon" data-testid="row-shortcuts">
          <span className="mp-onb-g">
            <span className="mp-onb-t">{t('shortcuts.switch')}</span>
            <span className="mp-onb-d">{t('shortcuts.switchDetail')}</span>
          </span>
          <ShortcutsSwitch testId="settings-shortcuts-switch" />
        </div>
      </div>
    </>
  );
}

function SectionPage({ section, title, sub }: { section: SettingsSection; title: string; sub: string | null }) {
  switch (section) {
    case 'household':
      return <HouseholdSettingsPage />;
    case 'targets':
      return <TargetsSettingsPage />;
    case 'categories':
      return <CategoriesPage />;
    case 'locations':
      // Go-bag G 8.2: /tabs/settings/locations/<id> is the location editor (Bag setup).
      return sub ? <LocationEditPage key={sub} id={sub} /> : <LocationsPage />;
    case 'reminders':
      return <RemindersPage />;
    case 'data':
      return <ExportImportPage />;
    case 'print':
      return <PrintPage />;
    case 'about':
      return <AboutPage />;
    case 'general':
      return <SettingsPage only="general" title={title} extra={<ShortcutsRow />} />;
    case 'privacy':
      return <SettingsPage only="privacy" title={title} />;
  }
}

export default function SettingsDesk() {
  const { t } = useTranslation(['settings', 'onboarding', 'desktop']);
  const router = useIonRouter();
  const history = useHistory();
  const { pathname } = useLocation();
  const settings = useSettings();
  const household = useHousehold();
  const pets = usePets();
  const categories = useCategories();
  const locations = useLocations();
  const raw = selectedId(pathname, ROUTES.settings);
  const section: SettingsSection | null = isSection(raw) ? raw : null;
  const subPart = pathname.slice(ROUTES.settings.length + 1).split('/')[1];
  const sub = subPart ? decodeURIComponent(subPart) : null;

  // §4.5 rule 3: the bare list URL opens the first section.
  useEffect(() => {
    if (pathname === ROUTES.settings || (raw !== null && section === null)) history.replace(ROUTES.settingsHousehold);
  }, [pathname, raw, section, history]);

  const label: Record<SettingsSection, string> = {
    household: t('settings:household.row'),
    targets: t('settings:days.row'),
    categories: t('settings:categories.row'),
    locations: t(locations?.some((l) => l.isBag) ? 'settings:locations.rowBags' : 'settings:locations.row'),
    reminders: t('settings:reminders.row'),
    data: t('settings:data.export'),
    print: t('settings:data.print'),
    general: t('desktop:settings.general'),
    privacy: t('desktop:settings.privacy'),
    about: t('settings:about.licence'),
  };

  const people =
    household && pets
      ? formatList(
          [
            household.adults > 0 ? t('settings:household.adults', { count: household.adults }) : '',
            household.children > 0 ? t('settings:household.children', { count: household.children }) : '',
            pets.filter((p) => p.type === 'dog').length > 0 ? t('settings:household.dog', { count: pets.filter((p) => p.type === 'dog').length }) : '',
            pets.filter((p) => p.type === 'cat').length > 0 ? t('settings:household.cat', { count: pets.filter((p) => p.type === 'cat').length }) : '',
            pets.filter((p) => p.type === 'other').length > 0 ? t('settings:household.otherPet', { count: pets.filter((p) => p.type === 'other').length }) : '',
          ].filter(Boolean),
          'enumeration',
        )
      : '';
  const detail: Partial<Record<SettingsSection, string>> = {
    household: people,
    targets: settings ? t('onboarding:target.days', { count: settings.targetDays }) : '',
    categories: categories ? t('settings:categories.detail', { count: categories.length }) : '',
    locations: locations ? t('settings:locations.detail', { count: locations.length }) : '',
  };

  const groups: { title: string; items: SettingsSection[] }[] = [
    { title: t('settings:sections.household'), items: ['household', 'targets'] },
    { title: t('settings:sections.inventory'), items: ['categories', 'locations'] },
    { title: t('settings:sections.reminders'), items: ['reminders'] },
    { title: t('settings:sections.data'), items: ['data', 'print'] },
    { title: t('settings:sections.about'), items: ['general', 'privacy', 'about'] },
  ];

  const go = (s: SettingsSection) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    router.push(`${ROUTES.settings}/${s}`, 'none');
  };

  let content: ReactNode = null;
  if (section) {
    content = (
      <Suspense fallback={null}>
        <Embedded className="mp-embed--section">
          <SectionPage key={`${section}/${sub ?? ''}`} section={section} title={label[section]} sub={sub} />
        </Embedded>
      </Suspense>
    );
  }

  return (
    <IonPage data-testid="page-settings" className="mp-desk-page mp-split mp-setdesk">
      <div className="mp-setdesk__list">
        <header className="mp-desk-head mp-desk-head--list">
          <h1 className="mp-desk-head__title" tabIndex={-1} data-desk-heading>
            {t('settings:title')}
          </h1>
        </header>
        <nav className="mp-setdesk__nav" aria-label={t('desktop:settings.a11y')}>
          {groups.map((group) => (
            <div key={group.title} className="mp-setdesk__group">
              <h2 className="mp-desk-lbl">{group.title}</h2>
              {group.items.map((s) => (
                <a
                  key={s}
                  href={`${ROUTES.settings}/${s}`}
                  className={`mp-setdesk__item${s === section ? ' mp-setdesk__item--on' : ''}`}
                  aria-current={s === section ? 'page' : undefined}
                  onClick={go(s)}
                  data-testid={`settings-nav-${s}`}
                >
                  <span className="mp-setdesk__t">{label[s]}</span>
                  {detail[s] && <span className="mp-setdesk__d mp-num">{detail[s]}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className="mp-setdesk__detail" id="mp-content">
        {content}
      </div>
    </IonPage>
  );
}
