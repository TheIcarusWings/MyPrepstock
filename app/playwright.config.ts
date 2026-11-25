// SPDX-License-Identifier: GPL-3.0-only
import { defineConfig, devices } from '@playwright/test';
import { FAKE_CAMERA_Y4M } from './tests/e2e/fake-camera';
import { FLAGS, FLAGS_PORT, PROD, PROD_PORT } from './tests/e2e/ports';

// The tests run against the production build (`npm run build` first) served by `vite preview` on
// port E2E_PORT (default 4173). A second server builds the same app with the test flags
// (VITE_TEST_FLAGS=1: `?seed=`, `?fake=`) into dist-testflags/ and serves it on port
// E2E_TESTFLAG_PORT (default 4174; tests/e2e/startup.spec.ts). Specs take both from tests/e2e/ports.ts.
// Locally, point PW_CHROMIUM_PATH at a pre-installed Chromium; CI installs the browser itself.
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: PROD,
    ...devices['Pixel 7'],
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'pwa', testIgnore: /scan-camera\.spec\.ts/ },
    {
      // Chromium's fake camera plays a generated video of a barcode (T14 end-to-end decode).
      name: 'camera',
      testMatch: /scan-camera\.spec\.ts/,
      use: {
        permissions: ['camera'],
        launchOptions: {
          ...(executablePath ? { executablePath } : {}),
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            `--use-file-for-fake-video-capture=${FAKE_CAMERA_Y4M}`,
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command: `npm run preview -- --port ${PROD_PORT} --strictPort --host localhost`,
      url: PROD,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command:
        'npx vite build --outDir dist-testflags --emptyOutDir --logLevel warn && ' +
        `npx vite preview --outDir dist-testflags --port ${FLAGS_PORT} --strictPort --host localhost`,
      // VITE_DONATION_URL: the Android support row of tests/e2e/settings.spec.ts. VITE_LANGS: all
      // ten languages, the eight placeholder locales included (tests/e2e/overflow.spec.ts, i18n.spec.ts).
      env: {
        VITE_TEST_FLAGS: '1',
        VITE_DONATION_URL: 'https://example.org/donate',
        VITE_LANGS: 'all',
      },
      url: FLAGS,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
