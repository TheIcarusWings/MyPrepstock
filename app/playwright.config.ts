// SPDX-License-Identifier: GPL-3.0-only
import { defineConfig, devices } from '@playwright/test';
import { FAKE_CAMERA_Y4M } from './tests/e2e/fake-camera';

// The tests run against the production build served by `vite preview`.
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
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort --host localhost',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
