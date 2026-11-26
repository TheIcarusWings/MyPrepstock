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
  settingsAbout: '/tabs/settings/about',
  /** Desktop only (docs/design/desktop-web.md §4.5): the inline rows of the phone's Settings root. */
  settingsGeneral: '/tabs/settings/general',
  settingsPrivacy: '/tabs/settings/privacy',
  /** Desktop only (§5.1): a batch selected on Expiring. */
  expiringBatch: '/tabs/expiring/:batchId',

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
  return resolveOverlayPath(`${ROUTES.add}?productId=${encodeURIComponent(productId)}`);
}

/** Scan detect: the add flow for a barcode that was read or typed (docs/architecture.md 9.1). */
export function addBarcodePath(barcode: string): string {
  return resolveOverlayPath(`${ROUTES.add}?barcode=${encodeURIComponent(barcode)}`);
}

/** "Add without barcode": an item named by hand, or a self-filled water container (9.6). */
export function addKindPath(kind: 'item' | 'water'): string {
  return resolveOverlayPath(`${ROUTES.add}?kind=${kind}`);
}

export function expiringBatchPath(batchId: string): string {
  return `${ROUTES.expiring}/${encodeURIComponent(batchId)}`;
}

/* ------------------------------------------------------------------ */
/* Dialogs as a query parameter (docs/design/desktop-web.md §5.1, §5.2 rule 4)                   */
/* ------------------------------------------------------------------ */

/** `?add=` on desktop: `scan`, `item`, `water`, `barcode:<digits>` or `product:<id>`. */
export const ADD_PARAM = 'add';
/** `?dialog=kit-review` on desktop. */
export const DIALOG_PARAM = 'dialog';
export const KIT_REVIEW_DIALOG = 'kit-review';

/** The flat `?add=` value of an `/add` query (`?barcode=`, `?productId=`, `?kind=`). */
export function addParamFor(search: string): string {
  const params = new URLSearchParams(search);
  const barcode = params.get('barcode');
  if (barcode !== null) return `barcode:${barcode}`;
  const productId = params.get('productId');
  if (productId) return `product:${productId}`;
  return params.get('kind') === 'water' ? 'water' : 'item';
}

/** The `/add` query of a flat `?add=` value; `null` for `scan` (the scan step, not the flow). */
export function addSearchFor(value: string): string | null {
  if (value === 'scan') return null;
  if (value.startsWith('barcode:')) return `?barcode=${encodeURIComponent(value.slice(8))}`;
  if (value.startsWith('product:')) return `?productId=${encodeURIComponent(value.slice(8))}`;
  return `?kind=${value === 'water' ? 'water' : 'item'}`;
}

/** `pathname` + `search` with `name=value` set (or removed when `value` is null). */
export function withParam(
  location: { pathname: string; search: string },
  name: string,
  value: string | null,
): string {
  const params = new URLSearchParams(location.search);
  if (value === null) params.delete(name);
  else params.set(name, value);
  const query = params.toString();
  return `${location.pathname}${query ? `?${query.replace(/%3A/g, ':')}` : ''}`;
}

/** The add dialog over `location`, opened on `kind` (§5.2 rule 4). */
export function addDialogPath(location: { pathname: string; search: string }, kind: string): string {
  return withParam({ pathname: location.pathname, search: stripDialogs(location.search) }, ADD_PARAM, kind);
}

function stripDialogs(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(ADD_PARAM);
  params.delete(DIALOG_PARAM);
  const query = params.toString();
  return query ? `?${query}` : '';
}

/**
 * The page the dialogs open over while the desktop layout is on: the current tab path. `null` on
 * the phone layout (and on native builds), where `/add`, `/scan` and `/kit-review` are pages.
 * Set by the app shell (AppShell `OverlayHost`).
 */
let overlayHost: (() => { pathname: string; search: string }) | null = null;

export function setOverlayHost(host: (() => { pathname: string; search: string }) | null): void {
  overlayHost = host;
}

/** True when the add flow, scan and kit review open as dialogs (desktop web layout). */
export function overlaysAreDialogs(): boolean {
  return overlayHost !== null;
}

/**
 * One resolver for every path to the add flow, the scan screen and the kit review (§5.2 rule 4):
 * on the phone layout it returns the path unchanged; on desktop it returns the dialog form over the
 * current tab path, so call sites never branch.
 */
export function resolveOverlayPath(path: string): string {
  const host = overlayHost?.();
  if (!host) return path;
  const [pathname = '', search = ''] = path.split(/(?=\?)/);
  if (pathname === ROUTES.add) return addDialogPath(host, addParamFor(search));
  if (pathname === ROUTES.scanFull || pathname === ROUTES.scanTab) return addDialogPath(host, 'scan');
  if (pathname === ROUTES.kitReview)
    return withParam({ pathname: host.pathname, search: stripDialogs(host.search) }, DIALOG_PARAM, KIT_REVIEW_DIALOG);
  return path;
}
