// SPDX-License-Identifier: GPL-3.0-only
// Deterministic ScannerService for tests and for the `?fake=scanner` flag (section 3.2 rule 4).
// No camera and no wasm: tests drive it with `emit()`.
import { isAcceptableScan } from '../../domain/barcode';
import type { Barcode } from '../../domain/types';
import type {
  CameraPermission,
  ScannerError,
  ScannerService,
  ScanSession,
  StartResult,
} from './types';

export interface FakeScannerOptions {
  permission?: CameraPermission;
  /** Make `start()` fail with this error (R2, R3). */
  startError?: ScannerError;
  torch?: boolean;
  /** Make `preload()` reject. */
  preloadFails?: boolean;
  /**
   * Show a real camera preview (getUserMedia) without decoding it. Used for review screenshots;
   * tests leave it off.
   */
  previewCamera?: boolean;
}

export interface FakeScanner extends ScannerService {
  /** Delivers a decoded barcode to the active session, through the same check-digit rule. */
  emit(barcode: Barcode, format?: string): boolean;
  readonly state: {
    preloads: number;
    starts: number;
    active: boolean;
    paused: boolean;
    torch: boolean;
    stops: number;
  };
}

export function createFakeScanner(options: FakeScannerOptions = {}): FakeScanner {
  const state: FakeScanner['state'] = {
    preloads: 0,
    starts: 0,
    active: false,
    paused: false,
    torch: false,
    stops: 0,
  };
  let listeners = new Set<(barcode: Barcode, format: string) => void>();
  let stream: MediaStream | null = null;

  return {
    state,
    async checkPermission() {
      return options.permission ?? 'granted';
    },
    async preload() {
      state.preloads += 1;
      if (options.preloadFails) throw new Error('fake engine failure');
    },
    async start(video): Promise<StartResult> {
      state.starts += 1;
      if (options.startError) return { ok: false, error: options.startError };
      if (options.previewCamera && navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          video.muted = true;
          video.playsInline = true;
          video.srcObject = stream;
          await video.play().catch(() => {});
        } catch {
          stream = null;
        }
      }
      state.active = true;
      state.paused = false;
      listeners = new Set();
      const session: ScanSession = {
        torchAvailable: options.torch ?? false,
        onDetect(cb) {
          listeners.add(cb);
          return () => {
            listeners.delete(cb);
          };
        },
        async setTorch(on) {
          if (!options.torch) return false;
          state.torch = on;
          return true;
        },
        pause() {
          state.paused = true;
        },
        resume() {
          state.paused = false;
        },
        stop() {
          if (!state.active) return;
          state.active = false;
          state.stops += 1;
          stream?.getTracks().forEach((t) => t.stop());
          stream = null;
          listeners.clear();
        },
      };
      return { ok: true, session };
    },
    emit(barcode, format = 'ean_13') {
      if (!state.active || state.paused || !isAcceptableScan(barcode)) return false;
      state.paused = true;
      listeners.forEach((cb) => cb(barcode, format));
      return true;
    },
  };
}
