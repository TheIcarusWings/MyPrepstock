// SPDX-License-Identifier: GPL-3.0-only
// PWA update flow (docs/architecture.md 16.4 E18, 19 T25): the contract the UI sees.
export interface PwaUpdateStore {
  /** True while a new version is installed and waiting. */
  getSnapshot(): boolean;
  subscribe(listener: () => void): () => void;
  /** Called by the registration when a new worker is waiting. */
  setWaiting(update: () => Promise<void>): void;
  /** Activates the waiting worker; the page reloads once it has taken control. */
  apply(): Promise<void>;
  /** Hides the prompt for this page load (the update stays waiting). */
  dismiss(): void;
}
