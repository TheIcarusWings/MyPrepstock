// SPDX-License-Identifier: GPL-3.0-only
// App root: IonApp, router, providers and the start-up gate (docs/architecture.md 11.4, 16.4).
// The steps themselves are in boot.ts. The tab shell and every screen are a lazy chunk, loaded in
// parallel with the database: they import ui/hooks, which import the data layer and Dexie, and the
// initial JS must stay within its budget (§18.1).
import { IonApp } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { bootApp, finishBoot, type BootState } from './boot';
import { withNamespaces } from './i18n';
import type { PwaUpdateStore } from './services/pwa/types';
import type { BaseServices } from './services/types';
import { UpdatePrompt } from './ui/components/UpdatePrompt';
import { ServicesProvider } from './ui/hooks/useServices';
import { RestoreScreen, StartupErrorScreen } from './ui/pages/startup/StartupScreens';

// The Dashboard and Scan pages live in the shell chunk, so their strings load with it (§14.1).
const loadShell = () =>
  withNamespaces(['dashboard', 'scan'], () => import('./ui/components/AppShell'));
const AppShell = lazy(() => loadShell().then((m) => ({ default: m.AppShell })));

export type Boot = (base: BaseServices) => Promise<BootState>;

type GateState = { kind: 'loading' } | BootState;

/** Hides the splash after the next frame has painted (docs/architecture.md 10.8 rule 8, T20). */
function hideSplashAfterPaint(services: BaseServices): void {
  const hide = () => services.platform.hideSplash();
  if (typeof requestAnimationFrame !== 'function') {
    hide();
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(hide));
}

/** Mounted with the app shell, once its lazy chunk has loaded and rendered. */
function SplashHandOff({ services }: { services: BaseServices }) {
  useEffect(() => hideSplashAfterPaint(services), [services]);
  return null;
}

function StartupGate({ services, boot }: { services: BaseServices; boot: Boot }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<GateState>({ kind: 'loading' });
  // One boot per attempt, also when StrictMode runs the effect twice.
  const booting = useRef<{ attempt: number; promise: Promise<BootState> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (booting.current?.attempt !== attempt) {
      void loadShell().catch(() => undefined);
      booting.current = { attempt, promise: boot(services) };
    }
    booting.current.promise.then(
      (next) => {
        if (!cancelled) setState(next);
      },
      () => {
        if (!cancelled) setState({ kind: 'error', error: 'unavailable' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [services, boot, attempt]);

  // Step 5: the splash stays until a screen (app, restore or error) is decided and painted. The app
  // shell is a lazy chunk: its splash hand-off waits for it (<SplashHandOff> inside the Suspense),
  // so the splash never uncovers an empty page.
  const decidedOther = state.kind === 'restore' || state.kind === 'error';
  useEffect(() => {
    if (decidedOther) hideSplashAfterPaint(services);
  }, [decidedOther, services]);

  // Step 7, after the first paint of the app.
  const ready = state.kind === 'ready' ? state : null;
  useEffect(() => (ready ? ready.begin() : undefined), [ready]);

  switch (state.kind) {
    case 'loading':
      return null;
    case 'error':
      return (
        <StartupErrorScreen
          kind={state.error}
          onRetry={() => {
            setState({ kind: 'loading' });
            setAttempt((n) => n + 1);
          }}
          onExport={
            state.error === 'upgradeFailed'
              ? async () => (await state.exportReadable()) !== 'failed'
              : undefined
          }
        />
      );
    case 'restore': {
      const { started, snapshot } = state;
      return (
        <RestoreScreen
          exportedAt={snapshot.exportedAt}
          products={snapshot.counts.products}
          batches={snapshot.counts.batches}
          onRestore={async () => {
            try {
              await started.services.backup.restore(snapshot.file);
              setState(await finishBoot(started));
              return true;
            } catch {
              return false;
            }
          }}
          onStartFresh={() => {
            void finishBoot(started).then(setState);
          }}
        />
      );
    }
    case 'ready':
      return (
        <ServicesProvider services={state.services}>
          <IonReactRouter>
            <Suspense fallback={null}>
              <AppShell home={state.home} />
              <SplashHandOff services={services} />
            </Suspense>
          </IonReactRouter>
        </ServicesProvider>
      );
  }
}

export default function App({
  services,
  boot = bootApp,
  updates,
}: {
  services: BaseServices;
  /** The PWA update store (main.tsx, web build only); the "Update ready" prompt (E18). */
  updates?: PwaUpdateStore;
  /** main.tsx passes the dev flags; tests replace the data phase. */
  boot?: Boot;
}) {
  return (
    <IonApp>
      <StartupGate services={services} boot={boot} />
      {updates && <UpdatePrompt store={updates} />}
    </IonApp>
  );
}
