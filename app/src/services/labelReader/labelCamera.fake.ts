// SPDX-License-Identifier: GPL-3.0-only
// The camera stub of test-flag builds (`?fake=labelCamera`): no getUserMedia. The "preview" is a
// fixture image put on `window.__mpFakeLabelPhoto` (a data URL) by the end-to-end test, and the
// shutter returns that image, so the real reader runs on a known photo.
import type { CameraPermission, ScannerError } from '../scanner/types';
import { canvasFromFile } from './labelCamera';
import type { CameraStart, LabelCamera } from './types';

export interface FakeLabelCameraOptions {
  permission?: CameraPermission;
  startError?: ScannerError;
}

interface FakeCameraWindow {
  __mpFakeLabelPhoto?: string;
  __mpFakeLabelCameraOptions?: FakeLabelCameraOptions;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function createFakeLabelCamera(): LabelCamera {
  const hooks = (typeof window === 'undefined' ? {} : window) as FakeCameraWindow;
  const options = () => hooks.__mpFakeLabelCameraOptions ?? {};
  return {
    async checkPermission() {
      return options().permission ?? 'granted';
    },
    async start(): Promise<CameraStart> {
      const error = options().startError;
      if (error) return { ok: false, error };
      const url = hooks.__mpFakeLabelPhoto ?? '';
      const image = url ? await loadImage(url) : null;
      let stopped = false;
      return {
        ok: true,
        session: {
          torchAvailable: false,
          previewUrl: url || undefined,
          async setTorch() {
            return false;
          },
          capture() {
            if (stopped || !image) return null;
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext('2d')?.drawImage(image, 0, 0);
            return canvas;
          },
          stop() {
            stopped = true;
          },
        },
      };
    },
    fromFile: canvasFromFile,
  };
}
