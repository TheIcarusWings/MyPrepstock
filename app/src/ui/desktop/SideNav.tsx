// SPDX-License-Identifier: GPL-3.0-only
// The desktop navigation (docs/design/desktop-web.md §3; artboards 37 and 44): a 248 px sidebar at
// 1280 px and up, a 72 px rail from 768 to 1279. Links, not buttons, with `aria-current="page"` on
// the active section; "Scan or add item" is the primary action, not a destination. The skip link is
// the first focusable element of the page (§7.2).
import { useIonRouter } from '@ionic/react';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ROUTES } from '../../routes';
import { Icon, type IconName } from '../components/Icon';
import { useOnline } from '../hooks/useOnline';
import type { Layout } from '../hooks/useLayout';

interface NavItem {
  href: string;
  icon: IconName;
  labelKey: 'nav.dashboard' | 'nav.inventory' | 'nav.expiring' | 'nav.shopping' | 'nav.settings';
  /** The rail's visible label: the tab bar's short word, made to fit 64 px (§3.4, §9). */
  shortKey:
    | 'nav.tabShort.dashboard'
    | 'nav.tabShort.inventory'
    | 'nav.tabShort.expiring'
    | 'nav.tabShort.shopping'
    | 'nav.tabShort.settings';
  key: string;
  testId: string;
}

const ITEMS: readonly NavItem[] = [
  { href: ROUTES.dashboard, icon: 'dashboard', labelKey: 'nav.dashboard', shortKey: 'nav.tabShort.dashboard', key: '1', testId: 'side-dashboard' },
  { href: ROUTES.inventory, icon: 'inventory', labelKey: 'nav.inventory', shortKey: 'nav.tabShort.inventory', key: '2', testId: 'side-inventory' },
  { href: ROUTES.expiring, icon: 'expiring', labelKey: 'nav.expiring', shortKey: 'nav.tabShort.expiring', key: '3', testId: 'side-expiring' },
  // docs/design/shopping-list.md SL 12: between Expiring and Settings; Settings moves to key 5.
  { href: ROUTES.shoppingDesk, icon: 'cart', labelKey: 'nav.shopping', shortKey: 'nav.tabShort.shopping', key: '4', testId: 'side-shopping' },
  { href: ROUTES.settings, icon: 'settings', labelKey: 'nav.settings', shortKey: 'nav.tabShort.settings', key: '5', testId: 'side-settings' },
];

function KeyboardGlyph() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" className="mp-side__glyph">
      <path d="M4.5 6h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM6.5 10h.1M9.5 10h.1M12.5 10h.1M15.5 10h.1M17.5 10h.1M7 14h10" />
    </svg>
  );
}

function OfflineGlyph() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="mp-side__glyph">
      <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 9 6.8M12.5 6A6 6 0 0 1 18 10a4 4 0 0 1 2.5 6.5M17 18H7M3 3l18 18" />
    </svg>
  );
}

export interface SideNavProps {
  layout: Exclude<Layout, 'compact'>;
  badge: number;
  shortcuts: boolean;
  onAdd(): void;
  onShortcuts(): void;
  onSkip(): void;
}

export function SideNav({ layout, badge, shortcuts, onAdd, onShortcuts, onSkip }: SideNavProps) {
  const { t } = useTranslation();
  const { t: td } = useTranslation('desktop');
  const router = useIonRouter();
  const { pathname } = useLocation();
  const online = useOnline();
  const rail = layout !== 'wide';

  const go = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (pathname !== href) router.push(href, 'none');
  };

  const cap = (k: string) =>
    shortcuts ? (
      <kbd className="mp-key" aria-hidden="true">
        {k}
      </kbd>
    ) : null;

  return (
    <nav
      className={`mp-side${rail ? ' mp-side--rail' : ''}`}
      aria-label={t('nav.main.a11y')}
      data-testid="side-nav"
    >
      <a
        className="mp-skip"
        href="#mp-content"
        onClick={(e) => {
          e.preventDefault();
          onSkip();
        }}
        data-testid="skip-link"
      >
        {td('nav.skip')}
      </a>
      <div className="mp-side__brand">
        <span className="mp-side__mark" aria-hidden="true">
          <Icon name="inventory" size={20} />
        </span>
        {!rail && <span className="mp-side__name">{t('appName')}</span>}
      </div>
      <button
        type="button"
        className="mp-side__cta"
        onClick={onAdd}
        aria-label={rail ? td('nav.add') : undefined}
        data-tip={rail ? `${td('nav.add')}${shortcuts ? ' · N' : ''}` : undefined}
        aria-keyshortcuts={shortcuts ? 'N' : undefined}
        data-testid="side-add"
      >
        <Icon name="scan" size={20} />
        {!rail && <span className="mp-side__label">{td('nav.add')}</span>}
        {!rail && cap('N')}
      </button>
      {ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const label = t(item.labelKey);
        const showBadge = item.href === ROUTES.expiring && badge > 0;
        return (
          <a
            key={item.href}
            href={item.href}
            className={`mp-side__item${active ? ' mp-side__item--on' : ''}`}
            aria-current={active ? 'page' : undefined}
            aria-keyshortcuts={shortcuts ? item.key : undefined}
            onClick={go(item.href)}
            data-testid={item.testId}
            data-tip={rail && shortcuts ? item.key : undefined}
          >
            <span className="mp-side__icon">
              <Icon name={item.icon} size={20} />
              {showBadge && rail && (
                <em className="mp-side__badge" aria-hidden="true">
                  {badge}
                </em>
              )}
            </span>
            {rail ? (
              <>
                <span className="mp-side__label" aria-hidden="true">
                  {t(item.shortKey)}
                </span>
                <span className="mp-sr-only">{label}</span>
              </>
            ) : (
              <span className="mp-side__label">{label}</span>
            )}
            {showBadge && (
              <>
                {!rail && (
                  <em className="mp-side__badge" aria-hidden="true">
                    {badge}
                  </em>
                )}
                <span className="mp-sr-only">{t('nav.expiringBadge', { count: badge })}</span>
              </>
            )}
            {!rail && cap(item.key)}
          </a>
        );
      })}
      <div className="mp-side__gap" />
      {!online && (
        <p className="mp-side__offline" role="status" data-testid="side-offline">
          <OfflineGlyph />
          <span className={rail ? 'mp-sr-only' : 'mp-side__label'}>{td('nav.offline')}</span>
        </p>
      )}
      <button
        type="button"
        className="mp-side__item mp-side__keys"
        onClick={onShortcuts}
        aria-label={rail ? td('nav.shortcuts') : undefined}
        data-tip={rail ? `${td('nav.shortcuts')} · ?` : undefined}
        aria-keyshortcuts="?"
        data-testid="side-shortcuts"
      >
        <span className="mp-side__icon">
          <KeyboardGlyph />
        </span>
        {!rail && <span className="mp-side__label">{td('nav.shortcuts')}</span>}
        {!rail && cap('?')}
      </button>
    </nav>
  );
}
