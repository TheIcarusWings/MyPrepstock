// SPDX-License-Identifier: GPL-3.0-only
// Runs before any browser starts: prepares the fake camera video for scan-camera.spec.ts.
import { makeFakeCameraVideo } from './fake-camera';

export default async function globalSetup(): Promise<void> {
  const ok = await makeFakeCameraVideo();
  if (!ok) console.warn('ffmpeg not found: the fake-camera scan test will be skipped.');
}
