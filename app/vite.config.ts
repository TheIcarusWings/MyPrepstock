// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { languageAssetName, languagePacks } from './scripts/language-packs.ts';
import { ionicRouterPatch } from './scripts/ionic-router-patch.ts';
import { OCR_CHUNK_GLOBS, ocrAssets } from './scripts/ocr-assets.ts';
import { thirdPartyLicenses } from './scripts/licenses.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string;
};

/**
 * The CSP in index.html (architecture §15.2) is the production policy. The dev server injects an
 * inline React-refresh script and talks to its own websocket, so only in `vite serve` the policy
 * is relaxed for those two things. A production build never contains the relaxed policy.
 */
function devCsp(): Plugin {
  return {
    name: 'mp-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html
        .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        .replace("connect-src 'self'", "connect-src 'self' ws://localhost:* ws://127.0.0.1:*");
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    devCsp(),
    // Navigation during a page transition must not leave the wrong page on screen.
    ionicRouterPatch(),
    // Settings > About lists the third-party licences, read from node_modules at build time.
    thirdPartyLicenses(),
    // VITE_LANGS: the languages this build offers; their files beyond en and pt-PT (architecture 14.1).
    languagePacks({
      localesDir: fileURLToPath(new URL('./src/i18n/locales', import.meta.url)),
      pdfFontsDir: fileURLToPath(new URL('./src/services/pdf/fonts', import.meta.url)),
    }),
    // The label reader's engine and language data, under dist/ocr/ (ADR-0009): own origin, no CDN.
    ocrAssets({ appRoot: fileURLToPath(new URL('.', import.meta.url)) }),
    VitePWA({
      // A new worker waits until the person taps Reload (architecture 16.4 E18); services/pwa/update.ts.
      registerType: 'prompt',
      injectRegister: false,
      // The manifest is a static file in public/ (architecture §2).
      manifest: false,
      workbox: {
        // App shell, fonts, theme-init script and the scanner engine are precached. The zxing
        // reader .wasm (about 0.95 MB, emitted by the `?url` import in services/scanner/zxing.ts)
        // must be in the precache so the scanner initialises offline (architecture 10.1 rule 2).
        // The hero photographs (.webp, architecture 13.6) are precached too: they show offline.
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,webp,webmanifest,wasm,json}'],
        // Languages beyond en and pt-PT (assets/i18n/<lang>/, with the Cyrillic PDF font) and the
        // Cyrillic Inter cut are not precached: the app caches the active language's files when it is
        // chosen (i18n/packs.ts), and this route serves them from that cache offline (architecture 14.1).
        // The label reader is not precached either (ADR-0009): its files (ocr/: engine about 1.1 MB
        // gz, language data 0.7–3 MB each) are downloaded on the first "Read from label", after the
        // size is shown, and its own chunks (screens, strings, service, tesseract.js API, camera)
        // load with them. All of it goes into the `mp-ocr` cache that the route below serves
        // offline. Offline before that, the check step itself says a download is needed once.
        // The 512 px, maskable and apple-touch icons are photographs (icon v2) and are only read by
        // the browser when the app is installed, which needs the network anyway; icon-192.png is
        // shown in the app (reminders) and stays in the precache.
        globIgnores: [
          '**/node_modules/**/*',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
          'icons/apple-touch-icon.png',
          'assets/i18n/**',
          'fonts/inter-cyrillic-*',
          'ocr/**',
          ...OCR_CHUNK_GLOBS,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (url.pathname.startsWith('/ocr/') ||
                /^\/assets\/(?:ReadLabelSheet|ocrReader|ocrEngine|labelCamera|labelReader)[.-][^/]*\.(?:js|css)$/.test(url.pathname)),
            handler: 'CacheFirst',
            options: { cacheName: 'mp-ocr' },
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/assets/i18n/') ||
              url.pathname.includes('/fonts/inter-cyrillic-'),
            handler: 'CacheFirst',
            options: { cacheName: 'mp-languages' },
          },
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // No skipWaiting: an update waits for the person's Reload (the first install has no
        // previous worker, so it activates at once). clientsClaim makes the first visit controlled
        // so a reload straight after works offline.
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    // The scanner .wasm is always a separate, hashed file of the app (never inlined, never a CDN).
    // Language files are fetched by URL (scripts/language-packs.ts), so they are never inlined either.
    assetsInlineLimit: (file) =>
      file.endsWith('.wasm') || languageAssetName(file.replace(/\\/g, '/')) !== null
        ? false
        : undefined,
    rolldownOptions: {
      output: {
        assetFileNames: (asset) =>
          asset.originalFileNames
            .map((name) => languageAssetName(name.replace(/\\/g, '/')))
            .find((name) => name !== null) ?? 'assets/[name]-[hash][extname]',
      },
    },
    sourcemap: false,
  },
  // The dev server pre-bundles dependencies without the plugins above: patch there too.
  optimizeDeps: { rolldownOptions: { plugins: [ionicRouterPatch({ required: false })] } },
  server: { host: 'localhost' },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}'],
    css: false,
    // jsdom + Ionic UI tests are slow to cold-start when many files run in parallel (CI runners,
    // busy machines). 5 s, the default, gave load-dependent timeouts; the tests themselves are fast.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
