// SPDX-License-Identifier: GPL-3.0-only
// The route `/essentials` (docs/design/add-essentials.md E 4): the essentials picker, a page over the
// current tab like `/add`, with no tab bar. `?location=<bagId>` scopes it to a bag. A lazy chunk loaded
// with its `essentials` strings (AppShell).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { IonContent, IonPage, useIonRouter, useIonViewDidEnter } from '@ionic/react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { essentialsLocationOf, essentialsPath, ROUTES } from '../../../routes';
import { EssentialsScreen } from './EssentialsScreen';
import { noteScanPath } from '../scan/scanPlace';

export function EssentialsPage() {
  const router = useIonRouter();
  const { t } = useTranslation('common');
  const { search } = useLocation();
  const bagId = essentialsLocationOf(search);
  const [returned, setReturned] = useState(0);
  const [toastHost, setToastHost] = useState<HTMLDivElement | null>(null);
  const entered = useRef(false);
  useIonViewDidEnter(() => {
    if (entered.current) setReturned((n) => n + 1);
    entered.current = true;
  });

  const back = useCallback(() => {
    if (router.canGoBack()) router.goBack();
    else router.push(ROUTES.home, 'back', 'replace');
  }, [router]);
  // A row that leads to a tab switches to it, as the Dashboard's rows do; the rest push.
  const navigate = useCallback(
    (path: string) => {
      // A scan into this bag counts for that scan only (scanPlace.ts).
      noteScanPath(path);
      router.push(path, path.startsWith(`${ROUTES.tabs}/`) ? 'none' : 'forward');
    },
    [router],
  );
  const scope = useCallback(
    (id: string | null) => router.push(essentialsPath({ location: id }), 'none', 'replace'),
    [router],
  );
  const noLines = useCallback(() => router.push(ROUTES.add, 'none', 'replace'), [router]);

  return (
    <IonPage data-testid="page-essentials" className="mp-es-page">
      <IonContent className="mp-es-content" scrollY>
        <div className="mp-es-nav">
          <button type="button" className="mp-es-nb" onClick={back} data-testid="essentials-back">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
              <path d="m15 6-6 6 6 6" />
            </svg>
            {t('actions.back')}
          </button>
        </div>
        <EssentialsScreen
          bagId={bagId}
          onNavigate={navigate}
          onScope={scope}
          onNoLines={noLines}
          returned={returned}
          toastHost={toastHost}
        />
      </IonContent>
      <div className="mp-es-toastslot" ref={setToastHost} />
    </IonPage>
  );
}

export default EssentialsPage;
