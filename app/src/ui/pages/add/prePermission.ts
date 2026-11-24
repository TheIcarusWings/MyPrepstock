// SPDX-License-Identifier: GPL-3.0-only
// The reminder pre-permission sheet is T17's (docs/architecture.md 10.3 rule 5, 19 T16): after the
// first dated save the add flow asks `NotificationScheduler.shouldShowPrePermission()`. That service
// does not exist until T17 merges, so this is the no-op stand-in.
// TODO(T17): replace with `services.notifications.shouldShowPrePermission()` and open the sheet.
export async function shouldShowPrePermission(): Promise<boolean> {
  return false;
}
