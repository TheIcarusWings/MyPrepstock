// SPDX-License-Identifier: GPL-3.0-only
// The routes `/shopping` and `/shopping/bought` (docs/design/shopping-list.md SL 4): pages over the
// current tab like the essentials picker, with no tab bar. On the medium web layout the same pages
// show inside the tab outlet at `/tabs/shopping`. A lazy chunk loaded with its `shopping` strings.
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { useCallback, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { ROUTES } from '../../../routes';
import { BoughtScreen } from './BoughtScreen';
import { ShoppingScreen } from './ShoppingScreen';
import './shopping.css';

export function useShoppingNav() {
  const router = useIonRouter();
  const history = useHistory();
  const { pathname, search } = useLocation();
  const back = useCallback(() => {
    if (router.canGoBack()) router.goBack();
    else router.push(ROUTES.home, 'back', 'replace');
  }, [router]);
  const navigate = useCallback(
    (path: string) => router.push(path, path.startsWith(`${ROUTES.tabs}/`) && !path.startsWith(ROUTES.shoppingDesk) ? 'none' : 'forward'),
    [router],
  );
  const setQuery = useCallback(
    (patch: { scope?: string | null; mode?: 'shop' | null; line?: string | null }) => {
      const params = new URLSearchParams(history.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        if (v === null || (k === 'scope' && v === 'all')) params.delete(k);
        else params.set(k, v);
      }
      const query = params.toString().replace(/%3A/g, ':');
      history.replace(`${history.location.pathname}${query ? `?${query}` : ''}`);
    },
    [history],
  );
  return { back, navigate, setQuery, pathname, search };
}

export function ShoppingPage() {
  const { back, navigate, setQuery, search } = useShoppingNav();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <IonPage data-testid="page-shopping" className="mp-sl-page">
      <IonContent className="mp-sl-content" scrollY>
        <ShoppingScreen search={search} setQuery={setQuery} onNavigate={navigate} onBack={back} toastHost={host} />
      </IonContent>
      <div className="mp-sl-toastslot" ref={setHost} />
    </IonPage>
  );
}

export function BoughtPage() {
  const { back, navigate } = useShoppingNav();
  const router = useIonRouter();
  const start = useCallback((path: string) => router.push(path, 'forward', 'replace'), [router]);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <IonPage data-testid="page-bought" className="mp-sl-page">
      <IonContent className="mp-sl-content" scrollY>
        <BoughtScreen onNavigate={navigate} onStart={start} onBack={back} toastHost={host} />
      </IonContent>
      <div className="mp-sl-toastslot" ref={setHost} />
    </IonPage>
  );
}

export default ShoppingPage;
