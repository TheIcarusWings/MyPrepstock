// SPDX-License-Identifier: GPL-3.0-only
// Renders an existing page (an `IonPage` with its header and content) inside a pane or a dialog of
// the desktop layout (docs/design/desktop-web.md §4.2 rule 5, §4.5, §4.6 rule 5). Ionic's `IonPage`
// registers itself with the router outlet as a navigation view; inside a pane it must not, so the
// page is told there is no Ionic router here and renders as a plain `.ion-page` box that fills its
// container. Navigation through `useIonRouter` is unaffected (a separate context).
import { NavContext } from '@ionic/react';
import { useContext, useMemo, type ReactNode } from 'react';

export function Embedded({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  const nav = useContext(NavContext);
  const value = useMemo(() => ({ ...nav, hasIonicRouter: () => false }), [nav]);
  return (
    <div className={`mp-embed${className ? ` ${className}` : ''}`} aria-label={label}>
      <NavContext.Provider value={value}>{children}</NavContext.Provider>
    </div>
  );
}
