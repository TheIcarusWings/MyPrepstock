// SPDX-License-Identifier: GPL-3.0-only
// The Expiring route (docs/architecture.md 11.5, 19 T11). The screen is a lazy chunk, so the tab
// shell stays small; the chunk and its strings are precached with the app, so it loads offline.
import { IonPage } from '@ionic/react';
import { lazy, Suspense } from 'react';
import { withNamespaces } from '../../../i18n';

const ExpiringScreen = lazy(() =>
  withNamespaces(['expiring', 'inventory'], () => import('./ExpiringScreen')),
);

export function ExpiringPage() {
  return (
    <Suspense fallback={<IonPage />}>
      <ExpiringScreen />
    </Suspense>
  );
}
