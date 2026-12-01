// SPDX-License-Identifier: GPL-3.0-only
// Capacitor hook `capacitor:copy:after` (package.json; also runs inside `cap sync`): removes the
// label reader's engine and language data (dist/ocr/, about 25 MB) from the copy of the web app
// inside the native projects. Owner decision 3 (ADR-0009): on Android the files are downloaded on
// first use from app.myprepstock.com, not bundled; iPhone reads with Apple Vision only and never
// downloads them (owner decision, 1 Dec 2026). The PWA keeps serving dist/ocr/ from its own origin.
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The copied web app of each native platform. */
export const NATIVE_PUBLIC = {
  android: join('android', 'app', 'src', 'main', 'assets', 'public'),
  ios: join('ios', 'App', 'App', 'public'),
};

export function stripOcr(appRoot, platform) {
  const dir = NATIVE_PUBLIC[platform];
  if (!dir) return false;
  const ocr = join(appRoot, dir, 'ocr');
  if (!existsSync(ocr)) return false;
  rmSync(ocr, { recursive: true, force: true });
  return true;
}

const platform = process.env.CAPACITOR_PLATFORM_NAME;
if (platform && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (stripOcr(root, platform)) console.log(`[strip-native-ocr] removed ocr/ from the ${platform} web assets (downloaded on first use instead)`);
}
