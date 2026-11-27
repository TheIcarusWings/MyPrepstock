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
  /** Go-bag G 8.2: one location or bag (`new` with `?bag=1` creates a bag). */
  settingsLocation: '/tabs/settings/locations/:id',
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
 * Go-bag G 8.5 rule 2: an add flow (or the scan that leads to one) started from a bag carries the
 * bag as its location (`location`), and a kit gap row the checklist line (`essential`).
 */
export interface AddExtras {
  location?: string | null;
  essential?: string | null;
}

const EXTRA_KEYS = ['location', 'essential'] as const;

function extrasQuery(extras: AddExtras = {}): string {
  return EXTRA_KEYS.filter((k) => extras[k]).map((k) => `&${k}=${encodeURIComponent(extras[k] as string)}`).join('');
}

/** The extras of an `/add` or scan query. */
export function extrasOf(search: string): AddExtras {
  const params = new URLSearchParams(search);
  return { location: params.get('location'), essential: params.get('essential') };
}

/**
 * "Add batch" on item detail: the add flow opened as `known` for this product (docs/architecture.md
 * 8.7, 9). The add flow (T16) reads `productId`; this is the one place that spells the URL.
 */
export function addBatchPath(productId: string, extras?: AddExtras): string {
  return resolveOverlayPath(`${ROUTES.add}?productId=${encodeURIComponent(productId)}${extrasQuery(extras)}`);
}

/** Scan detect: the add flow for a barcode that was read or typed (docs/architecture.md 9.1). */
export function addBarcodePath(barcode: string, extras?: AddExtras): string {
  return resolveOverlayPath(`${ROUTES.add}?barcode=${encodeURIComponent(barcode)}${extrasQuery(extras)}`);
}

/** "Add without barcode": an item named by hand, or a self-filled water container (9.6). */
export function addKindPath(kind: 'item' | 'water', extras?: AddExtras): string {
  return resolveOverlayPath(`${ROUTES.add}?kind=${kind}${extrasQuery(extras)}`);
}

/** The scan screen (iOS and the PWA: the tab; Android: the full-screen page), with extras. */
export function scanPath(mode: 'ios' | 'md', extras?: AddExtras): string {
  const base = mode === 'ios' ? ROUTES.scanTab : ROUTES.scanFull;
  const query = extrasQuery(extras);
  return resolveOverlayPath(query ? `${base}?${query.slice(1)}` : base);
}

/** Bag setup or the plain location editor (docs/design/go-bag.md G 8.2, G 8.3). */
export function locationEditPath(locationId: string): string {
  return `${ROUTES.settingsLocations}/${encodeURIComponent(locationId)}`;
}

/** "Add a bag": Bag setup as New bag. */
export const NEW_BAG_PATH = `${ROUTES.settingsLocations}/new?bag=1`;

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

/** `|location=…|essential=…` after a flat `?add=` value (go-bag G 8.5 rule 2). */
function flatExtras(extras: AddExtras): string {
  return EXTRA_KEYS.filter((k) => extras[k]).map((k) => `|${k}=${extras[k] as string}`).join('');
}

/** A flat `?add=` value split into its base and its extras. */
export function splitAddValue(value: string): { base: string; extras: AddExtras } {
  const [base = '', ...rest] = value.split('|');
  const extras: AddExtras = {};
  for (const part of rest) {
    const [key, v] = part.split('=');
    if ((key === 'location' || key === 'essential') && v) extras[key] = v;
  }
  return { base, extras };
}

/** The flat `?add=` value of an `/add` query (`?barcode=`, `?productId=`, `?kind=`). */
export function addParamFor(search: string): string {
  const params = new URLSearchParams(search);
  const extras = flatExtras(extrasOf(search));
  const barcode = params.get('barcode');
  if (barcode !== null) return `barcode:${barcode}${extras}`;
  const productId = params.get('productId');
  if (productId) return `product:${productId}${extras}`;
  return `${params.get('kind') === 'water' ? 'water' : 'item'}${extras}`;
}

/** The `/add` query of a flat `?add=` value; `null` for `scan` (the scan step, not the flow). */
export function addSearchFor(value: string): string | null {
  const { base, extras } = splitAddValue(value);
  if (base === 'scan') return null;
  const tail = extrasQuery(extras);
  if (base.startsWith('barcode:')) return `?barcode=${encodeURIComponent(base.slice(8))}${tail}`;
  if (base.startsWith('product:')) return `?productId=${encodeURIComponent(base.slice(8))}${tail}`;
  return `?kind=${base === 'water' ? 'water' : 'item'}${tail}`;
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
  if (pathname === ROUTES.scanFull || pathname === ROUTES.scanTab) return addDialogPath(host, `scan${flatExtras(extrasOf(search))}`);
  if (pathname === ROUTES.kitReview)
    return withParam({ pathname: host.pathname, search: stripDialogs(host.search) }, DIALOG_PARAM, KIT_REVIEW_DIALOG);
  return path;
}
