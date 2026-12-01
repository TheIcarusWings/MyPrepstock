// SPDX-License-Identifier: GPL-3.0-only
// The route of item detail: `/tabs/inventory/:productId` (routes.ts `inventoryItem`, docs/architecture.md
// 11.5). A lazy chunk: AppShell loads it on first use so the initial JS stays within its budget.
import { IonPage, useIonRouter } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { addBatchPath, inventoryItemPath, ROUTES } from '../../../routes';
import { ItemDetail } from './ItemDetail';

export function ItemPage() {
  const { productId } = useParams<{ productId: string }>();
  const router = useIonRouter();
  return (
    <IonPage data-testid="page-item">
      <ItemDetail
        productId={productId}
        onBack={() => {
          if (router.canGoBack()) router.goBack();
          else router.push(ROUTES.inventory, 'back', 'replace');
        }}
        onDeleted={() => {
          // Back to Inventory, where the "Deleted" toast is: a plain Back when that is where the
          // item was opened from, else a replace so the deleted item is not left in the history.
          if (router.canGoBack() && router.routeInfo.pushedByRoute === ROUTES.inventory) router.goBack();
          else router.push(ROUTES.inventory, 'back', 'replace');
        }}
        onAddBatch={(id) => router.push(addBatchPath(id))}
        onOpenProduct={(id) => router.push(inventoryItemPath(id))}
      />
    </IonPage>
  );
}

export default ItemPage;
