// SPDX-License-Identifier: GPL-3.0-only
import { defineConfig, devices } from '@playwright/test';
import { FAKE_CAMERA_Y4M } from './tests/e2e/fake-camera';

// The tests run against the production build (`npm run build` first) served by `vite preview` on
// port 4173. A second server builds the same app with the test flags (VITE_TEST_FLAGS=1: `?seed=`,
// `?fake=`) into dist-testflags/ and serves it on port 4174 (tests/e2e/startup.spec.ts).
// Locally, point PW_CHROMIUM_PATH at a pre-installed Chromium; CI installs the browser itself.
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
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
      command: 'npm run preview -- --port 4173 --strictPort --host localhost',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command:
        'npx vite build --outDir dist-testflags --emptyOutDir --logLevel warn && ' +
        'npx vite preview --outDir dist-testflags --port 4174 --strictPort --host localhost',
      // VITE_DONATION_URL: the Android support row of tests/e2e/settings.spec.ts.
      env: { VITE_TEST_FLAGS: '1', VITE_DONATION_URL: 'https://example.org/donate' },
      url: 'http://localhost:4174',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
