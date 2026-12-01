// SPDX-License-Identifier: GPL-3.0-only
// Capacitor configuration (docs/architecture.md section 19, T3).
// - Plugins are allowlisted per platform. `cordova-plugin-purchase` is iOS only: its Android part
//   links Google Play Billing, which the no-Google rule forbids (section 10.7, CLAUDE.md).
// - The CapacitorHttp fetch/XHR patch stays OFF. The Open Food Facts client calls
//   `CapacitorHttp.get` explicitly; nothing else is routed natively (ADR-0008).
// - No `server.url`: the native apps load their bundled files only (section 15).
import type { CapacitorConfig } from '@capacitor/cli';

/** Plugins both native apps use (section 10.8 and 10.3). */
const SHARED_PLUGINS = [
  '@capacitor/app',
  '@capacitor/filesystem',
  '@capacitor/haptics',
  '@capacitor/local-notifications',
  '@capacitor/share',
  '@capacitor/splash-screen',
  '@capacitor/status-bar',
];

const config: CapacitorConfig = {
  appId: 'com.myprepstock.app',
  appName: 'MyPrepstock',
  webDir: 'dist',
  // Shared default; each platform below overrides it with its own allowlist.
  includePlugins: SHARED_PLUGINS,
  ios: {
    includePlugins: [...SHARED_PLUGINS, 'cordova-plugin-purchase'],
  },
  android: {
    // `@capacitor/file-transfer`: the label reader's downloads (ADR-0009). Android only: the
    // iPhone reads with Apple Vision and downloads nothing. Its native library is checked for
    // Google-only dependencies by scripts/check-android-deps.mjs like the rest.
    includePlugins: [...SHARED_PLUGINS, '@capacitor/file-transfer'],
    // No mixed content and no cleartext: the only network call is HTTPS (section 15.1).
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: false },
    SplashScreen: {
      // Hidden by PlatformService.hideSplash() once the start-up gate finishes (section 10.8 rule 8).
      launchAutoHide: false,
      backgroundColor: '#EEF1EF',
      showSpinner: false,
    },
    LocalNotifications: {
      // Android status-bar silhouette (res/drawable-*/ic_stat_myprepstock.png, scripts/gen-icons.mjs),
      // tinted pine in the notification shade.
      smallIcon: 'ic_stat_myprepstock',
      iconColor: '#0F5C4D',
    },
  },
};

export default config;
