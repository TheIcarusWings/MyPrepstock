// SPDX-License-Identifier: GPL-3.0-only
// ScannerService for every platform (docs/architecture.md 10.1, ADR-0003): getUserMedia in the
// WebView or browser, frames decoded by the zxing-wasm ponyfill. This file is small and may sit in
// the initial bundle; the engine itself (./zxing) is loaded with a dynamic import.
import type { HapticKind } from '../platform/types';
import { createAcceptFilter, normaliseDetected } from './accept';
import type {
  CameraPermission,
  ScannerError,
  ScannerService,
  ScanSession,
  StartResult,
} from './types';
import type { Engine } from './zxing';

export interface WebScannerOptions {
  /** Light haptic on a decoded barcode (platform.haptic). */
  haptic?: (kind: HapticKind) => void;
  /** Milliseconds clock for the accept rule; `performance.now` by default. */
  now?: () => number;
}

/** Rule 4: back camera, 720p ideal, no audio. */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1280 },
    height: { ideal: 720 },
  },
  audio: false,
};

/** Maps a getUserMedia failure to the states of section 16.3 (R2, R3). */
export function cameraErrorOf(error: unknown): ScannerError {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'permissionDenied';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'cameraInUse';
    default:
      return 'noCamera';
  }
}

function hasCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

function loadEngine(): Promise<Engine> {
  return import('./zxing').then((m) => m.loadEngine());
}

/** The central viewfinder band of a frame, in source pixels (rule 5). */
export function cropBand(width: number, height: number) {
  const sw = Math.round(width * 0.86);
  const sh = Math.round(Math.min(height * 0.62, sw * 0.62));
  return { sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw, sh };
}

const MAX_DECODE_WIDTH = 960;

type FrameCanvas = {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
};

function makeCanvas(): FrameCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(1, 1);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) return { canvas, ctx };
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
}

function createSession(
  video: HTMLVideoElement,
  stream: MediaStream,
  engine: Engine,
  options: WebScannerOptions,
): ScanSession {
  const now = options.now ?? (() => performance.now());
  const track = stream.getVideoTracks()[0];
  const capabilities = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
    torch?: boolean;
  };
  const listeners = new Set<(barcode: string, format: string) => void>();
  const filter = createAcceptFilter();
  const frame = makeCanvas();
  let paused = false;
  let stopped = false;
  let inFlight = false;
  let handle: number | null = null;

  const schedule = () => {
    if (stopped) return;
    if ('requestVideoFrameCallback' in video) {
      handle = video.requestVideoFrameCallback(() => void tick());
    } else {
      handle = requestAnimationFrame(() => void tick());
    }
  };

  const cancel = () => {
    if (handle === null) return;
    if ('cancelVideoFrameCallback' in video) video.cancelVideoFrameCallback(handle);
    else cancelAnimationFrame(handle);
    handle = null;
  };

  async function tick(): Promise<void> {
    handle = null;
    if (stopped) return;
    if (paused || inFlight || !frame || video.readyState < 2 || video.videoWidth === 0) {
      schedule();
      return;
    }
    inFlight = true;
    schedule(); // keep the frame callbacks flowing; at most one decode is in flight
    try {
      const { sx, sy, sw, sh } = cropBand(video.videoWidth, video.videoHeight);
      const scale = Math.min(1, MAX_DECODE_WIDTH / sw);
      const dw = Math.max(1, Math.round(sw * scale));
      const dh = Math.max(1, Math.round(sh * scale));
      if (frame.canvas.width !== dw || frame.canvas.height !== dh) {
        frame.canvas.width = dw;
        frame.canvas.height = dh;
      }
      frame.ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
      const results = await engine.detect(frame.ctx.getImageData(0, 0, dw, dh));
      if (stopped || paused) return;
      const first = results
        .map((r) => normaliseDetected(r.rawValue, r.format))
        .find((d) => d !== null);
      const accepted = filter.push(first ?? null, now());
      if (accepted) {
        options.haptic?.('success');
        paused = true; // rule 6: decoding stops while the result sheet is open
        listeners.forEach((cb) => cb(accepted.barcode, accepted.format));
      }
    } catch {
      // A frame that cannot be read is skipped; the next one is tried.
    } finally {
      inFlight = false;
    }
  }

  video.srcObject = stream;
  schedule();

  return {
    torchAvailable: capabilities.torch === true,
    onDetect(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    async setTorch(on) {
      if (!track || capabilities.torch !== true) return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
    pause() {
      paused = true;
    },
    resume() {
      if (stopped) return;
      filter.resetStreak();
      paused = false;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      cancel();
      stream.getTracks().forEach((t) => t.stop());
      if (video.srcObject === stream) video.srcObject = null;
      listeners.clear();
    },
  };
}

export function createWebScanner(options: WebScannerOptions = {}): ScannerService {
  return {
    async checkPermission(): Promise<CameraPermission> {
      if (!hasCamera()) return 'unavailable';
      try {
        const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
        return status.state;
      } catch {
        return 'prompt';
      }
    },

    async preload() {
      await loadEngine();
    },

    async start(video): Promise<StartResult> {
      if (!hasCamera()) return { ok: false, error: 'noCamera' };
      const enginePromise = loadEngine();
      enginePromise.catch(() => {}); // handled below; avoids an unhandled rejection meanwhile
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
      } catch (error) {
        return { ok: false, error: cameraErrorOf(error) };
      }
      let engine: Engine;
      try {
        engine = await enginePromise;
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        return { ok: false, error: 'engineFailed' };
      }
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');
      const session = createSession(video, stream, engine, options);
      try {
        await video.play();
      } catch {
        // Autoplay of a muted inline stream is allowed everywhere we ship; a rejected play() only
        // means the element was detached meanwhile.
      }
      return { ok: true, session };
    },
  };
}
