// SPDX-License-Identifier: GPL-3.0-only
// Everything the desktop layout adds around the tab pages (docs/design/desktop-web.md §3, §4.6, §6):
// the sidebar or rail, the add and kit review dialogs, the shortcuts dialog and the one keydown
// listener. Rendered by AppShell's TabsLayout only while the layout is not compact, on the web.
import { useIonRouter } from '@ionic/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { addDialogPath, ROUTES } from '../../routes';
import { TOAST_HOST_ID, toastHostChanged } from '../components/UndoToast';
import type { Layout } from '../hooks/useLayout';
import { useShortcuts } from '../shortcuts/useShortcuts';
import { AddDialog, EssentialsDialog, KitReviewDialog } from './dialogs';
import { focusVisiblePage, focusInventorySearch } from './focus';
import { useShortcutsEnabled } from './prefs';
import { ShortcutsDialog } from './ShortcutsDialog';
import { SideNav } from './SideNav';
import './desktop.css';

const SECTION: Record<'dashboard' | 'inventory' | 'expiring' | 'shopping' | 'settings', string> = {
  dashboard: ROUTES.dashboard,
  inventory: ROUTES.inventory,
  expiring: ROUTES.expiring,
  shopping: ROUTES.shoppingDesk,
  settings: ROUTES.settings,
};

export function DesktopChrome({ layout, badge }: { layout: Exclude<Layout, 'compact'>; badge: number }) {
  const router = useIonRouter();
  const history = useHistory();
  const location = useLocation();
  const enabled = useShortcutsEnabled();
  const [help, setHelp] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  const openAdd = useCallback(() => {
    history.push(addDialogPath(history.location, 'scan'));
  }, [history]);

  const openHelp = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    setHelp(true);
  }, []);
  const closeHelp = useCallback(() => {
    setHelp(false);
    window.setTimeout(() => opener.current?.focus?.(), 0);
  }, []);

  useShortcuts({
    enabled,
    pathname: () => history.location.pathname,
    helpOpen: () => help,
    closeHelp,
    run: (action) => {
      switch (action) {
        case 'add':
          openAdd();
          break;
        case 'help':
          openHelp();
          break;
        case 'search':
          if (!history.location.pathname.startsWith(ROUTES.inventory)) router.push(ROUTES.inventory, 'none');
          focusInventorySearch();
          break;
        default: {
          const href = SECTION[action];
          if (history.location.pathname !== href) router.push(href, 'none');
        }
      }
    },
  });

  const inTabs = location.pathname.startsWith(`${ROUTES.tabs}/`);
  // The one toast host of the desktop layout (UndoToast): toasts move into it once it is there.
  useEffect(() => {
    toastHostChanged();
    return () => {
      window.setTimeout(toastHostChanged, 0);
    };
  }, [inTabs]);

  // Onboarding (after "Delete all data") is outside the tabs: no sidebar there.
  if (!inTabs) return null;

  return (
    <>
      <SideNav
        layout={layout}
        badge={badge}
        shortcuts={enabled}
        onAdd={openAdd}
        onShortcuts={openHelp}
        onSkip={focusVisiblePage}
      />
      <AddDialog />
      <KitReviewDialog />
      <EssentialsDialog />
      <ShortcutsDialog open={help} onClose={closeHelp} />
      <div id={TOAST_HOST_ID} className="mp-desk-toasts" />
    </>
  );
}
