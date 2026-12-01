// SPDX-License-Identifier: GPL-3.0-only
// The camera of "Read from label" (docs/design/label-check.md §4.2): a live preview with a frame
// guide, and a still taken on the shutter tap, cropped to the guide at the sensor's full resolution
// (ADR-0009: small print is lost when the whole frame is downscaled). Same getUserMedia path and
// error mapping as the barcode scanner (services/scanner); no decoding runs on the stream.
import { cameraErrorOf } from '../scanner/scanner.web';
import { guideCrop, photoSize } from './preprocess';
import type { LabelCamera } from './types';

export type { CameraSession, CameraStart, LabelCamera } from './types';

/** Back camera, as sharp as it offers (the crop keeps only the guide's part). */
export const LABEL_CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 3840 },
    height: { ideal: 2160 },
  },
  audio: false,
};

const hasCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export function createLabelCamera(): LabelCamera {
  return {
    async checkPermission() {
      if (!hasCamera()) return 'unavailable';
      try {
        return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state;
      } catch {
        return 'prompt';
      }
    },
    async start(video) {
      if (!hasCamera()) return { ok: false, error: 'noCamera' };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(LABEL_CAMERA_CONSTRAINTS);
      } catch (error) {
        return { ok: false, error: cameraErrorOf(error) };
      }
      const track = stream.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      let stopped = false;
      return {
        ok: true,
        session: {
          torchAvailable: caps.torch === true,
          async setTorch(on) {
            if (!track || caps.torch !== true) return false;
            try {
              await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
              return true;
            } catch {
              return false;
            }
          },
          capture(guide, view) {
            if (stopped || video.readyState < 2 || video.videoWidth === 0) return null;
            const { sx, sy, sw, sh } = guideCrop({ width: video.videoWidth, height: video.videoHeight }, view, guide);
            const canvas = document.createElement('canvas');
            canvas.width = sw;
            canvas.height = sh;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return null;
            ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
            return canvas;
          },
          stop() {
            if (stopped) return;
            stopped = true;
            stream.getTracks().forEach((t) => t.stop());
            if (video.srcObject === stream) video.srcObject = null;
          },
        },
      };
    },
    fromFile: canvasFromFile,
  };
}

/** A picked image file as a canvas (the photo picker, and the desktop without a camera). */
export async function canvasFromFile(file: Blob): Promise<HTMLCanvasElement | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const size = photoSize(bitmap.width, bitmap.height);
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    }
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
}
