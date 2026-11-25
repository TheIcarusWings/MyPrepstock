// SPDX-License-Identifier: GPL-3.0-only
// The iOS tip jar (docs/architecture.md 10.7). Three consumable In-App Purchase products; prices
// come from StoreKit only. A purchase is finished at once and changes nothing in the app: no
// entitlement, no feature, no stored state (rule 4).

export type TipId = 'small' | 'medium' | 'large';

/** The tiers in the order the Support sheet lists them. */
export const TIP_IDS: readonly TipId[] = ['small', 'medium', 'large'];

/** App Store product ids (rule 2). They must match App Store Connect and `Tips.storekit` exactly. */
export const TIP_STORE_IDS: Readonly<Record<TipId, string>> = {
  small: 'com.myprepstock.app.tip.small',
  medium: 'com.myprepstock.app.tip.medium',
  large: 'com.myprepstock.app.tip.large',
};

export interface TipProduct {
  id: TipId;
  storeId: string;
  /** Formatted by StoreKit for the user's storefront ("0,99 €"). Never computed by the app. */
  localizedPrice: string;
}

export type LoadProductsResult =
  { ok: true; products: TipProduct[] } | { ok: false; error: 'storeUnavailable' };

/** `purchased`: approved and finished. `pending`: Ask to Buy. `cancelled`: the user closed it. */
export type PurchaseOutcome = 'purchased' | 'cancelled' | 'pending' | 'failed';

export interface PurchasesService {
  /** True on iOS only (capabilities.tips). */
  readonly available: boolean;
  loadProducts(): Promise<LoadProductsResult>;
  purchase(id: TipId): Promise<PurchaseOutcome>;
}
