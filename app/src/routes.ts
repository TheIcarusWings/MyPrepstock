// SPDX-License-Identifier: GPL-3.0-only
// Route path constants: docs/architecture.md section 11.5. Only the tab routes and the Android
// full-screen scan route exist in T2; the other paths are reserved for the screen tasks.
export const ROUTES = {
  /** Where `/` goes once the start-up gate has finished and onboarding is completed. */
  home: '/tabs/dashboard',

  welcome: '/welcome',
  onboardingHousehold: '/onboarding/household',
  onboardingPreferences: '/onboarding/preferences',

  tabs: '/tabs',
  dashboard: '/tabs/dashboard',
  inventory: '/tabs/inventory',
  inventoryItem: '/tabs/inventory/:productId',
  /** Scan as a tab: iOS and the PWA. */
  scanTab: '/tabs/scan',
  /** Scan as a full-screen page opened from the Android FAB. */
  scanFull: '/scan',
  expiring: '/tabs/expiring',
  settings: '/tabs/settings',
  settingsHousehold: '/tabs/settings/household',
  settingsTargets: '/tabs/settings/targets',
  settingsReminders: '/tabs/settings/reminders',
  settingsCategories: '/tabs/settings/categories',
  settingsLocations: '/tabs/settings/locations',
  settingsData: '/tabs/settings/data',
  /** Entry point of "Print inventory sheet" (T19 builds the screen). */
  settingsPrint: '/tabs/settings/print',
  /** iOS "Support MyPrepstock": the tip-jar sheet is built by T21. */
  settingsSupport: '/tabs/settings/support',
  settingsAbout: '/tabs/settings/about',

  /** Modal over the current tab. */
  add: '/add',
  /** Modal. */
  kitReview: '/kit-review',
  /** Start-up gate only. */
  restore: '/restore',
} as const;

export function inventoryItemPath(productId: string): string {
  return `${ROUTES.inventory}/${encodeURIComponent(productId)}`;
}

/**
 * "Add batch" on item detail: the add flow opened as `known` for this product (docs/architecture.md
 * 8.7, 9). The add flow (T16) reads `productId`; this is the one place that spells the URL.
 */
export function addBatchPath(productId: string): string {
  return `${ROUTES.add}?productId=${encodeURIComponent(productId)}`;
}

/** Scan detect: the add flow for a barcode that was read or typed (docs/architecture.md 9.1). */
export function addBarcodePath(barcode: string): string {
  return `${ROUTES.add}?barcode=${encodeURIComponent(barcode)}`;
}

/** "Add without barcode": an item named by hand, or a self-filled water container (9.6). */
export function addKindPath(kind: 'item' | 'water'): string {
  return `${ROUTES.add}?kind=${kind}`;
}
