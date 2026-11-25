// SPDX-License-Identifier: GPL-3.0-only
// The Inventory route (docs/architecture.md 11.5, 19 T9). The screen is a lazy chunk, so the tab
// shell stays small; the chunk is precached with the app, so it also loads offline.
import { IonPage } from '@ionic/react';
import { lazy, Suspense } from 'react';
import { withNamespaces } from '../../../i18n';

const InventoryScreen = lazy(() =>
  withNamespaces(['inventory'], () => import('./InventoryScreen')),
);

export function InventoryPage() {
  return (
    <Suspense fallback={<IonPage />}>
      <InventoryScreen />
    </Suspense>
  );
}
