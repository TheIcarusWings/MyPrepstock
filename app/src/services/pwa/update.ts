// SPDX-License-Identifier: GPL-3.0-only
// PWA update flow (docs/architecture.md 16.4 E18, 19 T25). A new service worker waits instead of
// taking over; the app shows "Update ready" and the person decides when to reload, so a page is
// never replaced mid-task. Native builds ship their files inside the app and never register one.
import type { PwaUpdateStore } from './types';

export function createPwaUpdateStore(): PwaUpdateStore {
  let waiting = false;
  let update: (() => Promise<void>) | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    getSnapshot: () => waiting,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setWaiting(fn) {
      update = fn;
      waiting = true;
      emit();
    },
    async apply() {
      await update?.();
    },
    dismiss() {
      waiting = false;
      emit();
    },
  };
}

/** The app-wide store, filled by registerPwa() in main.tsx. */
export const pwaUpdate = createPwaUpdateStore();

/** Registers the service worker (production web builds only). */
export async function registerPwa(): Promise<void> {
  const { registerSW } = await import('virtual:pwa-register');
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pwaUpdate.setWaiting(() => updateSW(true));
    },
  });
}
