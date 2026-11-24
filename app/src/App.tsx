// SPDX-License-Identifier: GPL-3.0-only
// App root: IonApp, router, providers and the start-up gate (docs/architecture.md 11.4).
import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import type { Services } from './services/types';
import { AppShell } from './ui/components/AppShell';
import { ServicesProvider } from './ui/hooks/useServices';

/**
 * One step of the start-up sequence of section 11.4. Steps run in order before the first screen.
 *   1. apply appearance from the localStorage mirror   done in main.tsx, before first paint
 *   2. open db, seed if new                            T4
 *   3. restore check (section 10.4.6)                  T18
 *   4. i18n init with settings.language                done in main.tsx (stored/device language until T4)
 *   5. hide splash                                     below, once the steps have finished
 *   6. route: onboarding if not completed, else tabs   T7 (until then ROUTES.home)
 *   7. after first paint: backup.start(), notifications.reconcile('start'), lookupQueue.drain(),
 *      scanner.preload() when idle                     the owning tasks
 */
export interface StartupStep {
  id: string;
  run(services: Services): Promise<void>;
}

/** Empty in T2: the database and restore steps arrive with T4 and T18. */
export const STARTUP_STEPS: readonly StartupStep[] = [];

function StartupGate({ services, children }: { services: Services; children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const step of STARTUP_STEPS) await step.run(services);
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [services]);

  useEffect(() => {
    if (ready) services.platform.hideSplash();
  }, [ready, services]);

  return ready ? <>{children}</> : null;
}

export default function App({ services }: { services: Services }) {
  return (
    <ServicesProvider services={services}>
      <IonApp>
        <StartupGate services={services}>
          <IonReactRouter>
            <AppShell />
          </IonReactRouter>
        </StartupGate>
      </IonApp>
    </ServicesProvider>
  );
}
