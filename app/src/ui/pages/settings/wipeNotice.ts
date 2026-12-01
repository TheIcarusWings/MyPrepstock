// SPDX-License-Identifier: GPL-3.0-only
// What "Delete all data" could not remove, for the short notice shown after the wipe. The wipe
// resets the settings, and the onboarding gate moves to Welcome before the last step (the label
// reader's files) has run, so the notice is kept here and Welcome subscribes to it.

export type WipeNotice = 'labelReader';

let notice: WipeNotice | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setWipeNotice(next: WipeNotice | null): void {
  notice = next;
  emit();
}

export function wipeNotice(): WipeNotice | null {
  return notice;
}

export function subscribeWipeNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
