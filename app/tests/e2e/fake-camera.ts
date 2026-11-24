// SPDX-License-Identifier: GPL-3.0-only
// A fake camera for Chromium (--use-file-for-fake-video-capture): a .y4m video of an EAN-13,
// drawn with bwip-js and converted with ffmpeg. Generated before the browser starts (global setup);
// when ffmpeg is missing the camera test is skipped with a note.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bwipjs from 'bwip-js/node';

export const FAKE_CAMERA_BARCODE = '4006381333931';
const dir = join(tmpdir(), 'myprepstock-e2e');
export const FAKE_CAMERA_Y4M = join(dir, `ean13-${FAKE_CAMERA_BARCODE}.y4m`);
export const FAKE_CAMERA_PNG = join(dir, `ean13-${FAKE_CAMERA_BARCODE}.png`);

export function hasFfmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Writes the .y4m (640 x 480, the barcode centred on white). Returns false without ffmpeg. */
export async function makeFakeCameraVideo(): Promise<boolean> {
  if (existsSync(FAKE_CAMERA_Y4M)) return true;
  if (!hasFfmpeg()) return false;
  mkdirSync(dir, { recursive: true });
  const png = await bwipjs.toBuffer({
    bcid: 'ean13',
    text: FAKE_CAMERA_BARCODE,
    scale: 4,
    height: 22,
    includetext: true,
    paddingwidth: 16,
    paddingheight: 12,
    backgroundcolor: 'FFFFFF',
  });
  writeFileSync(FAKE_CAMERA_PNG, png);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-loop',
      '1',
      '-i',
      FAKE_CAMERA_PNG,
      '-vf',
      'scale=min(560\\,iw):-2,pad=640:480:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p',
      '-r',
      '10',
      '-frames:v',
      '10',
      FAKE_CAMERA_Y4M,
    ],
    { stdio: 'inherit' },
  );
  return existsSync(FAKE_CAMERA_Y4M);
}
