// SPDX-License-Identifier: GPL-3.0-only
// Reads the platform once at start-up (docs/architecture.md 3.2 rule 1). Capacitor injects
// `window.Capacitor` into the WebView before the app loads, so no @capacitor package is imported
// here and the PWA bundle carries no native bridge code.
import type { Platform } from './types';

interface CapacitorGlobal {
  getPlatform?: () => string;
}

export function detectPlatform(globalObject: object = globalThis): Platform {
  const capacitor = (globalObject as { Capacitor?: CapacitorGlobal }).Capacitor;
  const name = capacitor?.getPlatform?.();
  return name === 'ios' || name === 'android' ? name : 'web';
}
