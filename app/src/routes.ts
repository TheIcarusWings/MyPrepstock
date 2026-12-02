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
  /** The essentials picker (docs/design/add-essentials.md E 4): a page over the current tab. */
  essentials: '/essentials',
  /** Start-up gate only. */
  restore: '/restore',
  /**
   * The shopping list (docs/design/shopping-list.md SL 4): a page over the current tab on phones
   * (`?scope=`, `?mode=shop`, `?line=`), and "Add what you bought".
   */
  shopping: '/shopping',
  shoppingBought: '/shopping/bought',
  /** Desktop (and the medium layout): the list is a section of the sidebar. */
  shoppingDesk: '/tabs/shopping',
  shoppingDeskBought: '/tabs/shopping/bought',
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
  /** add-essentials.md E 4: presets the name field of `/add?kind=item` (trimmed, at most 80). */
  name?: string | null;
  /** shopping-list.md SL 8: the shopping line this add is for (`queue`: match a ticked line). */
  shopping?: string | null;
  /** shopping-list.md SL 8: the amount the add starts at (the line's amount). */
  quantity?: string | null;
}

const EXTRA_KEYS = ['location', 'essential', 'name', 'shopping', 'quantity'] as const;

/** The longest `name` an `/add` path carries. */
export const NAME_EXTRA_MAX = 80;

const cleanName = (name: string | null | undefined): string | null => {
  const v = (name ?? '').trim().slice(0, NAME_EXTRA_MAX);
  return v === '' ? null : v;
};

function extrasQuery(extras: AddExtras = {}): string {
  const clean = { ...extras, name: cleanName(extras.name) };
  return EXTRA_KEYS.filter((k) => clean[k]).map((k) => `&${k}=${encodeURIComponent(clean[k] as string)}`).join('');
}

/** The extras of an `/add` or scan query. */
export function extrasOf(search: string): AddExtras {
  const params = new URLSearchParams(search);
  return {
    location: params.get('location'),
    essential: params.get('essential'),
    name: cleanName(params.get('name')),
    shopping: params.get('shopping'),
    quantity: params.get('quantity'),
  };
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

/**
 * The essentials picker (add-essentials.md E 4): At home, or scoped to a bag with `location`. On the
 * desktop layout, the `?dialog=essentials` dialog over the current page.
 */
export function essentialsPath(extras: { location?: string | null } = {}): string {
  const query = extras.location ? `?location=${encodeURIComponent(extras.location)}` : '';
  return resolveOverlayPath(`${ROUTES.essentials}${query}`);
}

/** The bag an essentials path or dialog value is scoped to. */
export function essentialsLocationOf(search: string): string | null {
  const params = new URLSearchParams(search);
  const direct = params.get('location');
  if (direct) return direct;
  const dialog = params.get(DIALOG_PARAM);
  return dialog ? (splitAddValue(dialog).extras.location ?? null) : null;
}

/** The shopping list: the phone page, or the sidebar section on the desktop layout (SL 4). */
export function shoppingPath(options: { scope?: string | null; mode?: 'shop' | null; line?: string | null } = {}): string {
  const params = new URLSearchParams();
  if (options.scope && options.scope !== 'all') params.set('scope', options.scope);
  if (options.mode) params.set('mode', options.mode);
  if (options.line) params.set('line', options.line);
  const query = params.toString().replace(/%3A/g, ':');
  const base = overlaysAreDialogs() ? ROUTES.shoppingDesk : ROUTES.shopping;
  return `${base}${query ? `?${query}` : ''}`;
}

/** "Add what you bought" (SL 8). */
export function shoppingBoughtPath(): string {
  return overlaysAreDialogs() ? ROUTES.shoppingDeskBought : ROUTES.shoppingBought;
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
/** `?dialog=essentials` (with `|location=<id>`) on desktop: the essentials picker (add-essentials.md E 4). */
export const ESSENTIALS_DIALOG = 'essentials';

/**
 * `|location=…|essential=…|name=…` after a flat `?add=` value (go-bag G 8.5 rule 2). A name is
 * URI-encoded, so a `|` or `=` typed in it does not split the value.
 */
function flatExtras(extras: AddExtras): string {
  const clean = { ...extras, name: cleanName(extras.name) };
  return EXTRA_KEYS.filter((k) => clean[k])
    .map((k) => `|${k}=${k === 'name' ? encodeURIComponent(clean[k] as string) : (clean[k] as string)}`)
    .join('');
}

/** A flat `?add=` value split into its base and its extras. */
export function splitAddValue(value: string): { base: string; extras: AddExtras } {
  const [base = '', ...rest] = value.split('|');
  const extras: AddExtras = {};
  for (const part of rest) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const key = part.slice(0, at);
    const v = part.slice(at + 1);
    if ((key === 'location' || key === 'essential' || key === 'shopping' || key === 'quantity') && v) extras[key] = v;
    if (key === 'name' && v) {
      try {
        extras.name = cleanName(decodeURIComponent(v));
      } catch {
        extras.name = cleanName(v);
      }
    }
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
  if (pathname === ROUTES.essentials) {
    const location = new URLSearchParams(search).get('location');
    const value = `${ESSENTIALS_DIALOG}${location ? `|location=${location}` : ''}`;
    return withParam({ pathname: host.pathname, search: stripDialogs(host.search) }, DIALOG_PARAM, value);
  }
  return path;
}
