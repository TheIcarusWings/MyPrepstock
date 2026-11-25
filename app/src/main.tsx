// SPDX-License-Identifier: GPL-3.0-only
// Entry point: creates the services and mounts <App> (docs/architecture.md 2.1, 11.4).
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import './ui/theme/material.css';
import './ui/theme/ionic-map.css';
import './ui/theme/global.css';

import { isPlatform, setupIonicReact } from '@ionic/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { bootApp } from './boot';
import { flagsEnabled, parseDevFlags } from './devFlags';
import { initI18n, setPseudoLocale } from './i18n';
import { pwaUpdate, registerPwa } from './services/pwa/update';
import { createServices } from './services';
import { detectPlatform } from './services/platform/detect';
import { initAppearance } from './ui/theme/appearance';
import { resolveMode, setAppMode } from './ui/theme/mode';
import { initStatusBar } from './ui/theme/statusBar';

async function bootstrap(): Promise<void> {
  // 1. Appearance from the localStorage mirror (public/theme-init.js already did this before paint).
  initAppearance();

  const flags = parseDevFlags(window.location.search, flagsEnabled());
  const mode = resolveMode(flags.mode, isPlatform('ios'));
  // Android back is handled in one place (ui/components/AppShell/back.ts), not also by Ionic.
  setupIonicReact({ mode, hardwareBackButton: false });
  setAppMode(mode);

  // 4. i18n: the stored or device language for the first paint; the start-up gate switches to
  //    settings.language once the database is open (boot.ts).
  setPseudoLocale(flags.pseudo);
  await initI18n(flags.lang);

  const platform = flags.platform ?? detectPlatform();
  const services = await createServices(platform, { fake: flags.fake });
  // Status bar per theme; the Scan screen keeps light text (ui/theme/statusBar.ts).
  initStatusBar(services.platform);

  const root = document.getElementById('root');
  if (!root) throw new Error('#root is missing from index.html');
  createRoot(root).render(
    <StrictMode>
      <App
        services={services}
        updates={platform === 'web' ? pwaUpdate : undefined}
        boot={(base) => bootApp(base, { fake: flags.fake, seed: flags.seed, lang: flags.lang })}
      />
    </StrictMode>,
  );

  // The service worker serves the PWA offline; native builds ship their files inside the app.
  if (import.meta.env.PROD && platform === 'web') {
    await registerPwa();
  }
}

void bootstrap();
