// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — domain types. Specified in docs/architecture.md (sections 4–8).
// This file has no runtime code except small constant tables; `Language` comes from the locale model.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Language } from './languages';

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

/** UUIDv7, lower-case canonical form, or a fixed built-in id such as `cat_water`. */
export type Id = string;
/** Calendar date in the device's local time zone, `YYYY-MM-DD`. Never carries a time or zone. */
export type LocalDate = string;
/** Calendar month, `YYYY-MM`. */
export type YearMonth = string;
/** Wall-clock time of day, 24 h, `HH:mm`. */
export type TimeOfDay = string;
/** Instant in UTC, ISO 8601 with milliseconds: `2026-11-24T10:15:30.123Z`. Sorts lexicographically. */
export type IsoInstant = string;
/** Digits only, 8–14 characters (EAN-8, UPC-A, EAN-13, GTIN-14). Stored exactly as scanned or typed. */
export type Barcode = string;
/** IndexedDB cannot index booleans, so indexed flags are stored as 0 or 1. */
export type Flag = 0 | 1;

/** Fields carried by every syncable record. */
export interface SyncFields {
  id: Id;
  /** Set once, on creation. */
  createdAt: IsoInstant;
  /** Set on every write, strictly increasing per record (see architecture.md 7.2). */
  updatedAt: IsoInstant;
  /** Tombstone. `null` while the record is live. Tombstoned records are never shown. */
  deletedAt: IsoInstant | null;
}

/* ------------------------------------------------------------------ */
/* Household and settings                                              */
/* ------------------------------------------------------------------ */

export const HOUSEHOLD_ID = 'household';
export const SETTINGS_ID = 'settings';

export interface Household extends SyncFields {
  id: typeof HOUSEHOLD_ID;
  /** Integer 0–20. `adults + children >= 1`. */
  adults: number;
  /** Integer 0–20. */
  children: number;
}

export type PetType = 'dog' | 'cat' | 'other';

export interface Pet extends SyncFields {
  type: PetType;
  /** Optional display name; `null` shows the localised type ("Dog"). */
  name: string | null;
  /** Millilitres of water a day. Integer >= 0. */
  waterMlPerDay: number;
  /** Grams of food a day. Integer >= 0. */
  foodGPerDay: number;
  /** Order of the pet cards. */
  sortOrder: number;
}

/** App defaults used to pre-fill a new pet card. They are editable, not official guidance. */
export const PET_DEFAULTS: Record<PetType, { waterMlPerDay: number; foodGPerDay: number }> = {
  dog: { waterMlPerDay: 1000, foodGPerDay: 250 },
  cat: { waterMlPerDay: 250, foodGPerDay: 70 },
  other: { waterMlPerDay: 0, foodGPerDay: 0 },
};

export type UnitSystem = 'metric' | 'imperial';
/** One of `LANGUAGE_CODES` (domain/languages.ts, the locale model). */
export type { Language };
export type Appearance = 'system' | 'light' | 'dark';

export interface AlertThreshold {
  /** Days before the due date. Integer 1–365. */
  days: number;
  /** Whether a notification is scheduled for this threshold. Buckets ignore this switch. */
  enabled: boolean;
}

export interface Settings extends SyncFields {
  id: typeof SETTINGS_ID;
  /** Days to cover. Integer 1–365. Default 7. */
  targetDays: number;
  /** Default 3000 (from the country preset). Multiple of 500, range 500–20000. */
  waterMlPerPersonPerDay: number;
  /** Default 2000. Range 500–6000. */
  kcalPerAdultPerDay: number;
  /** Default 1400. Range 300–6000. */
  kcalPerChildPerDay: number;
  /** Exactly three entries, strictly descending by `days`. Default 90 / 30 / 7, all enabled. */
  alertThresholds: [AlertThreshold, AlertThreshold, AlertThreshold];
  /** Master switch for system notifications. Default false until the user allows reminders. */
  remindersEnabled: boolean;
  /** Every notification fires at this local time. Default "09:00". */
  notificationTime: TimeOfDay;
  kitReviewEnabled: boolean;
  /** Default 6. Range 1–24. */
  kitReviewIntervalMonths: number;
  /** Self-filled water is due this many months after its fill date. Default 6. Range 1–24. */
  waterRotationMonths: number;
  unitSystem: UnitSystem;
  language: Language;
  appearance: Appearance;
  /** Open Food Facts lookup switch. Default true. */
  lookupEnabled: boolean;
  /** `CountryPreset.id`, e.g. "pt" or "custom". */
  countryPresetId: string;
  /** `null` until onboarding finishes. */
  onboardingCompletedAt: IsoInstant | null;
  /** Highlighted on the add-flow location step. */
  lastUsedLocationId: Id | null;
}

/* ------------------------------------------------------------------ */
/* Categories and locations                                            */
/* ------------------------------------------------------------------ */

/** What stock in a category counts toward. */
export type CategoryRole = 'water' | 'food' | 'petFood' | 'other';

export type BuiltInCategoryId =
  | 'cat_water'
  | 'cat_food'
  | 'cat_medicine'
  | 'cat_light_power'
  | 'cat_fuel_cooking'
  | 'cat_pets'
  | 'cat_tools_other';

export interface Category extends SyncFields {
  builtIn: boolean;
  /** i18n key (`categories.<key>`) while the name has not been edited; else `null`. */
  nameKey: string | null;
  /** User-typed name. `null` while `nameKey` is used. Exactly one of the two is non-null. */
  name: string | null;
  role: CategoryRole;
  /** Placeholder art and fallback icon; see `ui/illustrations`. */
  illustrationId: IllustrationId;
  sortOrder: number;
}

/** Go-bag type (docs/design/go-bag.md G 2.1): kept at home, or a car kit. */
export type BagType = 'home' | 'car';
/** `preset` = the kit list of the active country preset; `none` = no kit checklist. */
export type BagChecklist = 'preset' | 'none';
/** Who a bag is for. `null` on the location = the whole household, following later changes. */
export interface BagPeople {
  /** Integer 0–20. */
  adults: number;
  /** Integer 0–20. `adults + children >= 1`. */
  children: number;
}

export interface Location extends SyncFields {
  /** i18n key (`locations.<key>`) for a seeded location that has not been renamed; else `null`. */
  nameKey: string | null;
  /** User-typed name. Exactly one of `nameKey` and `name` is non-null. */
  name: string | null;
  sortOrder: number;
  /** Schema version 2 (go-bags, G 2.1). The bag fields exist on every location. */
  isBag: boolean;
  bagType: BagType;
  /** "Kept in the Hall". ≤ 60 characters; empty → null. */
  keptIn: string | null;
  /** Bag target in hours, 1–720. Default 72. */
  targetHours: number;
  /** `null` = the whole household. */
  people: BagPeople | null;
  /** Owner decision Q19: off by default; on adds the household pets' water and food. */
  includePets: boolean;
  /** Owner decision Q22: defaults to `bagType === 'home'`. */
  countsTowardHome: boolean;
  checklist: BagChecklist;
}

/** A live location flagged as a bag. */
export type LiveBag = Location & { isBag: true; deletedAt: null };

/** Bag fields of a location that is not a bag yet (G 2.1 defaults). */
export const LOCATION_BAG_DEFAULTS: Pick<
  Location,
  'isBag' | 'bagType' | 'keptIn' | 'targetHours' | 'people' | 'includePets' | 'countsTowardHome' | 'checklist'
> = {
  isBag: false,
  bagType: 'home',
  keptIn: null,
  targetHours: 72,
  people: null,
  includePets: false,
  countsTowardHome: true,
  checklist: 'preset',
};

/* ------------------------------------------------------------------ */
/* Products and batches                                                */
/* ------------------------------------------------------------------ */

/** Counting units with translated singular and plural forms (`units.<id>`). */
export type UnitId =
  | 'unit' | 'bottle' | 'can' | 'carton' | 'pack' | 'jar' | 'bar' | 'bag' | 'box'
  | 'tablet' | 'kit' | 'cartridge' | 'battery' | 'roll' | 'container' | 'custom';

export type ProductKind = 'standard' | 'waterContainer';
export type ProductSource = 'off' | 'manual' | 'preset';
export type KcalBasis = 'g' | 'ml';
/** State of an Open Food Facts suggestion that arrived after the user named the product. */
export type SuggestionState = 'none' | 'available' | 'applied' | 'dismissed';

/**
 * Where a readiness number came from (docs/design/label-check.md §3.2, §5.1): copied from the Open
 * Food Facts cache, typed on this phone, read from the label with the camera, or a country preset.
 */
export type NumberSource = 'off' | 'user' | 'label' | 'preset';
/** Which weight `massG` is, for a tin or jar with two weights (rule R4). */
export type MassKind = 'net' | 'drained';
/** The plausibility rules R1–R13 of docs/design/label-check.md §3.4. */
export type LabelFlagId =
  | 'missingSize' | 'unitMismatch' | 'multipack' | 'twoWeights' | 'sizeOutlier'
  | 'missingEnergy' | 'waterHasEnergy' | 'maybeKj' | 'energyImpossible' | 'energyEqualsSize'
  | 'perPackEqualsPer100' | 'perPackDisagrees' | 'densityOutOfClass';

export interface Product extends SyncFields {
  /** `null` for items without a barcode. At most one live product per barcode. */
  barcode: Barcode | null;
  /** 1–120 characters after trimming. */
  name: string;
  brand: string | null;
  categoryId: Id;
  /** `waterContainer` = self-filled water; rotation runs from each batch's `filledOn`. */
  kind: ProductKind;
  /** Default `unit` ("units") for unknown products; `container` for water containers. */
  unit: UnitId;
  /** Free text, used only when `unit === 'custom'`. */
  unitLabel: string | null;
  /** Volume of one unit in millilitres. Required for `waterContainer`. */
  volumeMl: number | null;
  /** Mass of one unit in grams. */
  massG: number | null;
  /** Energy of one whole unit. Wins over `kcalPer100` when both are set. */
  kcalPerUnit: number | null;
  /** Energy per 100 g or 100 ml, as printed on labels and returned by Open Food Facts. */
  kcalPer100: number | null;
  /** Which of `massG` / `volumeMl` `kcalPer100` multiplies. `null` iff `kcalPer100` is `null`. */
  kcalBasis: KcalBasis | null;
  /** Where new batches go without asking. `null` = ask on the next add. */
  usualLocationId: Id | null;
  /** Where the name came from. Drives the Open Food Facts attribution line. */
  source: ProductSource;
  /** 1 when `missingDetails(product, category).length > 0`. Maintained by the repository. */
  needsDetails: Flag;
  suggestionState: SuggestionState;
  /** For `petFood` products: which pets eat it. `null` = any pet. */
  petType: PetType | null;
  /** `EssentialItem.id` of the checklist line this product satisfies, if any. */
  essentialId: string | null;
  notes: string | null;
  /** Schema version 3 (label check, §5.1): where `massG` / `volumeMl` came from. `null` iff both are null. */
  sizeSource: NumberSource | null;
  /** Where `kcalPer100` / `kcalPerUnit` came from. `null` iff both are null. */
  energySource: NumberSource | null;
  /** Net or drained weight; non-null only when `massG` is set (rule R4). */
  massKind: MassKind | null;
  /** When the user confirmed the size and energy ("Looks right", a fix). `null` = "Not checked yet". */
  checkedAt: IsoInstant | null;
  /** Flags the user kept ("Keep"); a field's entries are cleared when that field's value changes. */
  dismissedFlags: LabelFlagId[];
}

/**
 * A per-barcode label correction (store `labelCorrections`, synced, §5.2): the readiness numbers the
 * user set or confirmed for a barcode, used when the barcode is scanned and no live product has it.
 * Its `id` is always the barcode, so two devices merge instead of duplicating.
 */
export interface LabelCorrection extends SyncFields {
  barcode: Barcode;
  volumeMl: number | null;
  massG: number | null;
  massKind: MassKind | null;
  kcalPer100: number | null;
  kcalBasis: KcalBasis | null;
  kcalPerUnit: number | null;
  /** `user` or `label`, or `off` when the Open Food Facts value was confirmed unchanged. */
  sizeSource: NumberSource | null;
  energySource: NumberSource | null;
  /** `n` of rule R3 when "single ones" was chosen. */
  packCount: number | null;
  dismissedFlags: LabelFlagId[];
  checkedAt: IsoInstant | null;
}

/**
 * One stored line of the shopping list (store `shoppingItems`, synced, schema version 4;
 * docs/design/shopping-list.md SL 9.1). Only what the user chose is stored: their own lines, ticks,
 * "Not this trip" and pack choices. Worked-out lines (gaps, replacements, checklist lines) are derived
 * every time and have an `auto` row only while it carries something; its id is the line id (SL 5.1),
 * so two devices name the same line the same way.
 */
export type ShoppingItemKind = 'manual' | 'product' | 'auto';

export interface ShoppingItem extends SyncFields {
  kind: ShoppingItemKind;
  /** `manual`: 1 to 120 characters; else `null`. */
  name: string | null;
  /** `manual` only: the aisle (a live category) or `null` (Tools & other). */
  categoryId: Id | null;
  /** `product`: the product. `auto`: the pack choice of a water, food or pet-food line, else `null`. */
  productId: Id | null;
  /** `auto` gap lines only: "Any water / food" was chosen (then `productId` is `null`). */
  anyProduct: Flag;
  /** `manual`, `product`: 1 to 9,999 or `null`. `auto`: `null` (the amount is worked out). */
  quantity: number | null;
  /** `product` only: the batch this line replaces (added from Expiring). */
  replacesBatchId: Id | null;
  /** Set by a tick ("in the basket"), cleared by an untick. */
  checkedAt: IsoInstant | null;
  /** `auto` only: "Not this trip". */
  leftOut: Flag;
}

/** Device-local state of the list (`meta['shopping']`, SL 9.1): never exported or synced. */
export interface ShoppingMeta {
  mode: 'plan' | 'shop';
  /** `all`, `home` or `bag:<id>` (G 8.4 `scopeParam`). */
  scope: string;
  startedAt: IsoInstant | null;
  /** "Add what you bought": how many ticked lines the queue started with ("2 of 5"). */
  queueTotal?: number | null;
}

export type ExpiryPrecision = 'day' | 'month' | 'none';

export interface Batch extends SyncFields {
  productId: Id;
  /** Integer >= 0. A live batch has `quantity >= 1`; reaching 0 tombstones the batch. */
  quantity: number;
  /**
   * Effective expiry date. For `month` precision this is the last day of that month.
   * `null` iff `expiryPrecision === 'none'`.
   */
  expiryDate: LocalDate | null;
  expiryPrecision: ExpiryPrecision;
  locationId: Id;
  /** Fill date. Non-null iff the product is a `waterContainer` (then `expiryPrecision` is `none`). */
  filledOn: LocalDate | null;
  /** "Remind me in 7 days": hides the batch from urgency sections until this date. */
  snoozedUntil: LocalDate | null;
}

/** Fields that decide whether two batches of one product are the same batch. */
export interface BatchMergeKey {
  productId: Id;
  expiryDate: LocalDate | null;
  locationId: Id;
  filledOn: LocalDate | null;
}

export type StockEventType =
  | 'add' | 'use' | 'replace' | 'donate' | 'discard' | 'refill' | 'move' | 'adjust' | 'import';

/** One line of an item's History. One event per batch touched; one user action shares a `groupId`. */
export interface StockEvent extends SyncFields {
  groupId: Id;
  productId: Id;
  batchId: Id;
  type: StockEventType;
  /** Signed change in units. Negative for use, replace, donate, discard. 0 for refill and move. */
  quantityDelta: number;
  /** Batch quantity before the event, so Undo restores it exactly. */
  quantityBefore: number;
  /** Snapshots for the History line, valid even after the batch is gone. */
  locationId: Id;
  expiryDate: LocalDate | null;
  filledOn: LocalDate | null;
  /** For `refill`: the previous fill date. For `move`: `null`. */
  previousFilledOn: LocalDate | null;
  /** For `move`: the previous location. */
  previousLocationId: Id | null;
  /**
   * Schema version 3: the batch's date before this event, set when the event changed the expiry date
   * or its precision (a batch edit, a merge), so Undo restores it exactly. Both `null` otherwise.
   */
  previousExpiryDate: LocalDate | null;
  previousExpiryPrecision: ExpiryPrecision | null;
  occurredAt: IsoInstant;
}

/* ------------------------------------------------------------------ */
/* Open Food Facts cache and queue (device-local, not exported)        */
/* ------------------------------------------------------------------ */

export interface ScanCacheEntry {
  barcode: Barcode;
  status: 'found' | 'notFound';
  fetchedAt: IsoInstant;
  name: string | null;
  brand: string | null;
  /** The label quantity as text, e.g. "1,5 l". */
  quantityText: string | null;
  volumeMl: number | null;
  massG: number | null;
  kcalPer100: number | null;
  kcalBasis: KcalBasis | null;
  /** Derived from OFF category tags; `null` when not confident. */
  categoryHint: BuiltInCategoryId | null;
  /** Language of `name`, as reported by Open Food Facts. */
  lang: string | null;
  /** Energy in kJ per 100 g/ml (rule R8). Absent in rows cached before the label check. */
  kjPer100?: number | null;
  /** Open Food Facts `categories_tags`, at most 20 (rule R13). */
  offTags?: string[] | null;
  /** Drained weight in g, when Open Food Facts gives one (rule R4). */
  drainedMassG?: number | null;
}

export interface PendingLookup {
  barcode: Barcode;
  /** The product created while offline, to which the suggestion will be attached. */
  productId: Id | null;
  createdAt: IsoInstant;
  attempts: number;
  lastAttemptAt: IsoInstant | null;
  /** Earliest time of the next attempt. */
  nextAttemptAt: IsoInstant;
}

/* ------------------------------------------------------------------ */
/* Kit review                                                          */
/* ------------------------------------------------------------------ */

/** `loc:<locationId>` for each location, plus the four fixed checks. */
export type KitCheckId = string;
export const KIT_FIXED_CHECKS = ['dates', 'waterRefill', 'lightPower', 'essentials'] as const;

export interface KitReview extends SyncFields {
  startedOn: LocalDate;
  /** `null` while in progress. At most one review is in progress. */
  completedOn: LocalDate | null;
  /** Check ids present when the review started, in display order. */
  checkIds: KitCheckId[];
  /** Check id -> instant it was ticked. Absent = not done. */
  done: Record<KitCheckId, IsoInstant>;
  note: string | null;
}

/* ------------------------------------------------------------------ */
/* Notifications (device-local)                                        */
/* ------------------------------------------------------------------ */

export type ReminderKind = 'expiry' | 'refill' | 'kitReview' | 'snooze';

/** One planned reminder. The plan is recomputed from data; this table records what was scheduled. */
export interface PlannedReminder {
  /** Stable key, e.g. `exp:2027-03-31:30`, `refill:2026-12-12:7`, `kit:2027-03-14`, `snooze:<batchId>:<date>`. */
  key: string;
  /** Positive 31-bit integer handed to the OS. Derived from `key` (FNV-1a), see architecture.md 10.3. */
  notificationId: number;
  kind: ReminderKind;
  /** Local date and time the reminder fires, `YYYY-MM-DDTHH:mm`. */
  fireAtLocal: string;
  /** Due date the reminder is about. */
  dueDate: LocalDate;
  thresholdDays: number | null;
  batchIds: Id[];
  /** Hash of title + body, to detect that a scheduled notification needs replacing. */
  contentHash: string;
  /** `scheduled` = handed to the OS; `inApp` = shown in the app (PWA, or permission off). */
  state: 'scheduled' | 'inApp' | 'dismissed';
}

export type NotificationPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

/** Stored under `meta['notificationState']`. */
export interface NotificationState {
  /** When the pre-permission sheet was shown. `null` = not yet. It is shown once. */
  prePermissionShownAt: IsoInstant | null;
  prePermissionAnswer: 'allow' | 'notNow' | null;
  lastReconciledAt: IsoInstant | null;
  lastKnownPermission: NotificationPermission;
  /** True when the last plan had more entries than the budget. */
  truncated: boolean;
  /**
   * The device time zone and UTC offset the pending notifications were scheduled in
   * (`<IANA zone>|<offset minutes>`). A change forces a full reschedule (§5.2 rule 6).
   * Absent in rows written before rc2.
   */
  scheduledZone?: string | null;
}

/* ------------------------------------------------------------------ */
/* Change log, snapshot metadata, device meta                          */
/* ------------------------------------------------------------------ */

export type SyncedTable =
  | 'household' | 'pets' | 'settings' | 'categories' | 'locations'
  | 'products' | 'batches' | 'stockEvents' | 'kitReviews' | 'labelCorrections' | 'shoppingItems';

export interface ChangeLogEntry {
  /** Auto-increment primary key; the device-local order of writes. */
  seq?: number;
  table: SyncedTable;
  recordId: Id;
  op: 'put' | 'delete';
  /** Equal to the record's `updatedAt` after the write. */
  at: IsoInstant;
  deviceId: Id;
}

/** Stored under `meta['snapshot']`. */
export interface SnapshotMeta {
  lastWrittenAt: IsoInstant | null;
  lastDailyOn: LocalDate | null;
  /** `changeLog.seq` covered by the last snapshot. */
  lastSeq: number;
  lastError: string | null;
}

/** Keys of the `meta` key-value table. Values are device-local and never exported. */
export interface MetaValues {
  deviceId: Id;
  initialisedAt: IsoInstant;
  notificationState: NotificationState;
  snapshot: SnapshotMeta;
  lastExportAt: IsoInstant | null;
  storagePersisted: boolean | null;
  offBackoffUntil: IsoInstant | null;
  syncCursor: number | null;
  /**
   * Go-bag split suggestions dismissed on this device (G 8.9 item 6): bag id → the bag's
   * `splitSignature` when dismissed. A changed signature (people or target) shows it again.
   */
  bagSplitDismissed: Record<Id, string>;
  /**
   * Item deletions that can still be undone on this device: the Undo group of `deleteProduct` →
   * the product and its tombstone's `updatedAt` (to refuse an Undo after a later write). Entries
   * older than a day are dropped by the next deletion.
   */
  deletedProducts: Record<Id, { productId: Id; updatedAt: IsoInstant; at: IsoInstant }>;
  /** The shopping list on this device: plan or shop mode, the scope (shopping-list.md SL 9.1). */
  shopping: ShoppingMeta;
}
export interface MetaRow<K extends keyof MetaValues = keyof MetaValues> {
  key: K;
  value: MetaValues[K];
}

/* ------------------------------------------------------------------ */
/* Country presets (static data, bundled)                              */
/* ------------------------------------------------------------------ */

export type EssentialRule =
  /** Satisfied by the summed quantity of live products whose `essentialId` matches. */
  | { kind: 'linkedProducts' }
  /** Satisfied when water / food cover reaches the target days. */
  | { kind: 'waterTarget' }
  | { kind: 'foodTarget' };

/**
 * Where a line sits in the essentials picker (docs/design/add-essentials.md E 5.3). App defaults for
 * presentation, not the source's; labels are `presets:groups.<id>`.
 */
export type EssentialGroup = 'firstAid' | 'lightPower' | 'documents' | 'personal' | 'safety' | 'supplies';

export interface EssentialItem {
  /** Stable within a preset, e.g. "radio". Stored in `Product.essentialId`. */
  id: string;
  /** i18n key in the `presets` namespace. */
  labelKey: string;
  /** Category given to the placeholder product. */
  categoryId: BuiltInCategoryId;
  /** Needed quantity = `base + perPerson * (adults + children)`. Ignored for target rules. */
  base: number;
  perPerson: number;
  rule: EssentialRule;
  illustrationId: IllustrationId | null;
  /** The picker's group (E 5.3). Target lines (`waterTarget`, `foodTarget`) are `supplies`. */
  group: EssentialGroup;
  /** Whether the add flow asks the expiry date for a product added from this line (E 7.2). */
  expires: boolean;
  /** The unit of a product created from this line (E 7.2). */
  unit: UnitId;
  /**
   * Whether the line can be bought, so it can join the shopping list (shopping-list.md SL 5.4).
   * `false` for lines that are prepared rather than bought: copies of documents, contacts on paper,
   * cash, a change of clothes (owner decision, 2 Dec 2026).
   */
  shop: boolean;
}

export interface CountryPreset {
  id: string;
  /** ISO 3166-1 alpha-2, or `null` for "Other / custom". */
  countryCode: string | null;
  nameKey: string;
  waterMlPerPersonPerDay: number;
  targetDays: number;
  essentials: EssentialItem[];
  /**
   * Go-bag kit checklist (G 3.5): `linkedProducts` lines only, sharing ids and labels with
   * `essentials`. Water and food are not kit lines; the bag's meters track them.
   */
  kit: EssentialItem[];
  /** i18n key (`presets` namespace) of the kit's short name: "ANEPC kit", "Basic kit". */
  kitNameKey: string;
  /** `null` for the custom preset. Figures are verified in task T6. */
  source: { publisher: string; titleKey: string; url: string; verifiedOn: LocalDate } | null;
  disclaimerKey: string | null;
}

/* ------------------------------------------------------------------ */
/* Illustrations (assets delivered by task T30)                        */
/* ------------------------------------------------------------------ */

export type IllustrationId =
  | 'goBag' | 'waterTank' | 'bottledWater' | 'cans' | 'riceBucket' | 'firstAidKit'
  | 'batteries' | 'headlamp' | 'radio' | 'stove' | 'waterFilter' | 'clipboard'
  | 'petFood' | 'toolbox';

/* ------------------------------------------------------------------ */
/* Domain results                                                      */
/* ------------------------------------------------------------------ */

export type ExpiryBucket = 'expired' | 'd7' | 'd30' | 'd90' | 'later' | 'none';

export interface DueInfo {
  batchId: Id;
  /** Expiry date, or refill-by date for self-filled water. `null` = no date. */
  dueDate: LocalDate | null;
  kind: 'expiry' | 'refill' | 'none';
  /** `dueDate - today` in days. Negative = overdue. `null` when there is no date. */
  daysLeft: number | null;
  bucket: ExpiryBucket;
  snoozed: boolean;
}

export type NotCountedReason = 'noVolume' | 'noKcal' | 'noMass' | 'expired';

export interface ResourceCover {
  /** Per day, in ml (water), kcal (food) or g (pet food). */
  perDay: number;
  target: number;
  stock: number;
  /** `floor(stock * 10 / perDay) / 10`; `null` when `perDay` is 0. */
  days: number | null;
  short: number;
  met: boolean;
}

export interface Readiness {
  water: ResourceCover;
  food: ResourceCover;
  /** One entry per pet type present in the household. */
  petFood: Array<{ petType: PetType; cover: ResourceCover }>;
  /**
   * `min(water.days, food.days, each petFood[].cover.days that is not null)`,
   * one decimal (owner decision Q2: pet food can limit the headline).
   */
  coverDays: number | null;
  /** Every resource whose days equal `coverDays`; empty when `coverDays` is null. */
  limiting: Array<'water' | 'food' | { petFood: PetType }>;
  notCounted: Array<{ productId: Id; role: CategoryRole; reason: NotCountedReason }>;
}

export interface EssentialStatus {
  item: EssentialItem;
  needed: number;
  have: number;
  met: boolean;
}

export interface UsePlanLine {
  batchId: Id;
  take: number;
}

export type MergeDecision =
  | { action: 'merge'; batchId: Id; quantityBefore: number; quantityAfter: number }
  | { action: 'create' };

/* ------------------------------------------------------------------ */
/* Add flow                                                            */
/* ------------------------------------------------------------------ */

export type AddKind = 'known' | 'foundNew' | 'offline' | 'online' | 'manual' | 'water';
export type AddStep = 'scan' | 'found' | 'nf' | 'name' | 'cat' | 'chk' | 'exp' | 'day' | 'qty' | 'loc' | 'saved';

export type ExpiryAnswer =
  | { type: 'month'; month: YearMonth }
  | { type: 'day'; date: LocalDate }
  | { type: 'none' }
  | { type: 'filled'; date: LocalDate };

/** One finished date of an add with several dates (label-check.md §6.1). */
export interface AddLine {
  expiry: ExpiryAnswer;
  quantity: number;
}

/** The readiness numbers of one product, as the check card shows and edits them. */
export interface LabelValues {
  volumeMl: number | null;
  massG: number | null;
  kcalPer100: number | null;
  kcalBasis: KcalBasis | null;
  kcalPerUnit: number | null;
}

/** What the plausibility rules read besides the values (§3.4). */
export interface LabelContext {
  /** The Open Food Facts listing text, e.g. "6 x 1,5 l". */
  quantityText: string | null;
  offTags: string[] | null;
  kjPer100: number | null;
  drainedMassG: number | null;
}

/** The check card's working copy (the `chk` step and the item screen). Saved only when confirmed. */
export interface LabelDraft extends LabelValues {
  sizeSource: NumberSource | null;
  energySource: NumberSource | null;
  massKind: MassKind | null;
  dismissedFlags: LabelFlagId[];
  /** `n` when "single ones" was chosen on a multipack (R3); the quantity step pre-selects it. */
  packCount: number | null;
  /** True once confirmed: "Looks right" or a fix. */
  checked: boolean;
  context: LabelContext;
  /** The values come from a stored correction ("Using your correction"). */
  fromCorrection: boolean;
}

export interface AddFlowState {
  step: AddStep;
  kind: AddKind | null;
  /** Step to return to after editing one answer through a summary chip. */
  returnTo: AddStep | null;
  barcode: Barcode | null;
  productId: Id | null;
  name: string;
  categoryId: Id | null;
  /** The category Open Food Facts suggested (`foundNew`); `null` means the `cat` step is asked. */
  categoryHint: Id | null;
  /** True once the user typed in the name field (a `water` default name then stops following the size). */
  nameTouched: boolean;
  /** Container size for `water`, in ml. Default 10000. */
  containerMl: number;
  expiry: ExpiryAnswer | null;
  /** "Exact date" toggle on the expiry step. */
  exact: boolean;
  /** Month chosen while `exact` is on, waiting for the day. */
  pendingMonth: YearMonth | null;
  quantity: number;
  quantityConfirmed: boolean;
  locationId: Id | null;
  /** Usual place of a known product when the flow started. */
  usualLocationId: Id | null;
  usualAnswer: 'yes' | 'notNow' | null;
  result: AddResult | null;
  /**
   * Go-bag G 8.5 rule 2: an entry from a bag ("Scan into Car kit", a kit gap row, "Scan next into
   * Go-bag") starts with this location chosen; the `loc` step is skipped.
   */
  presetLocationId: Id | null;
  /** A kit gap row: the checklist line (`EssentialItem.id`) a new product is linked to. */
  essentialId: string | null;
  /** add-essentials.md E 7.2 rule 3: the line does not expire, so `exp` is not asked. */
  skipExpiry: boolean;
  /** E 7.2: the unit of a product created from the line; `null` = the usual default. */
  presetUnit: UnitId | null;
  /** Role of `categoryId`; decides whether the `chk` step is asked (label-check.md §3.1). */
  role: CategoryRole | null;
  /** A `known` product that was already checked: `chk` is skipped. */
  productChecked: boolean;
  /** The check card's values; `null` until the flow starts. */
  label: LabelDraft | null;
  /** True once the `chk` step was answered (Looks right, a fix, Skip, or an edit). */
  labelAnswered: boolean;
  /** Finished dates of an add with several dates; the current one is `expiry` / `quantity` (§6.1). */
  lines: AddLine[];
}

/** What one date of an add did (§6.1 Saving). */
export interface AddLineResult {
  batchId: Id;
  merge: MergeDecision;
  quantity: number;
  expiryDate: LocalDate | null;
  expiryPrecision: ExpiryPrecision;
  filledOn: LocalDate | null;
}

export interface AddResult {
  productId: Id;
  /** The first line's batch and merge decision. */
  batchId: Id;
  merge: MergeDecision;
  /** One entry per date, in order (a single-date add has one). */
  lines: AddLineResult[];
  newProduct: boolean;
  coverLine:
    | { type: 'water' | 'food'; daysBefore: number | null; daysAfter: number | null; stockAfter: number; target: number; short: number; met: boolean }
    | { type: 'notCounted'; role: 'water' | 'food' }
    | { type: 'unchanged' };
  askUsualPlace: boolean;
  firstDatedSave: boolean;
  /**
   * G 5: set when the chosen location is a bag. `homeCounts` is false for a bag whose
   * `countsTowardHome` is off; the home cover line is then left out.
   */
  bagCover?: {
    bagId: Id;
    before: { coverHours: number | null; waterHours: number | null; foodHours: number | null; waterStock: number; foodStock: number; limiting: Array<'water' | 'food' | { petFood: PetType }> };
    after: { coverHours: number | null; waterHours: number | null; foodHours: number | null; waterStock: number; foodStock: number; limiting: Array<'water' | 'food' | { petFood: PetType }> };
    targetHours: number;
    waterTarget: number;
    foodTarget: number;
    homeCounts: boolean;
  } | null;
}

export type AddEvent =
  | {
      type: 'start';
      kind: AddKind;
      barcode?: Barcode;
      product?: Product;
      cache?: ScanCacheEntry;
      /** `known`: quantity of the product's latest `add` event (§9.3); default 1. */
      lastQuantity?: number;
      /** `water`: the translated default name ("Jerrican 10 L"), shown until the user types. */
      defaultName?: string;
      /** Go-bag G 8.5 rule 2: the location chosen before the flow starts (a bag). */
      locationId?: Id;
      /**
       * `manual`: a name, category and checklist line given by a kit gap row or the essentials
       * picker, with the line's expiry rule and unit (add-essentials.md E 7.2).
       */
      preset?: { name: string; categoryId: Id; essentialId: string; skipExpiry?: boolean; unit?: UnitId };
      /** E 7.1, E 4: a known or scanned product added for a checklist line. */
      essentialId?: string;
      /** E 7.2 rule 5: a known product added from a line that does not expire. */
      skipExpiry?: boolean;
      /** E 7.3: the quantity the step starts at (what the line still needs). Wins over `lastQuantity`. */
      quantity?: number;
      /** `manual`: a name typed in the picker's search ("Add “candles” as a normal item"). */
      name?: string;
      /** Role of the starting category (known product, cache hint, preset). */
      role?: CategoryRole | null;
      /** A live label correction for the barcode (§3.7), overlaid on the cache values. */
      correction?: LabelCorrection;
    }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'restart' }
  | { type: 'jump'; to: AddStep }
  | { type: 'setName'; name: string }
  | { type: 'setContainerMl'; ml: number; defaultName?: string }
  | { type: 'pickCategory'; categoryId: Id; role?: CategoryRole }
  /** The check card changed its working copy (an edit or a fix). */
  | { type: 'setLabel'; label: LabelDraft }
  /** "Looks right" (`checked`), or "Skip for now"; advances. */
  | { type: 'checkDone'; checked: boolean; label?: LabelDraft }
  /** Rule R7 "Move to Food" on the check step. */
  | { type: 'setCategory'; categoryId: Id; role: CategoryRole }
  /** §6.1: the current date is finished, ask for the next one. */
  | { type: 'addAnotherDate' }
  /** §6.1: drop the current date and go back to the previous one's quantity. */
  | { type: 'removeLine' }
  /** §6.1: change the quantity of a finished date. */
  | { type: 'editLine'; index: number }
  | { type: 'toggleExact' }
  /** `quick`: one of the quick rows (+6 mo, +1 yr, +2 yr), which never opens the day step. */
  | { type: 'pickMonth'; month: YearMonth; quick?: boolean }
  | { type: 'pickDay'; day: number }
  | { type: 'pickNoExpiry' }
  | { type: 'pickFillDate'; date: LocalDate }
  | { type: 'setQuantity'; quantity: number }
  | { type: 'confirmQuantity' }
  | { type: 'pickLocation'; locationId: Id }
  | { type: 'saved'; result: AddResult }
  | { type: 'answerUsual'; answer: 'yes' | 'notNow' }
  /** E 7.1: "Don't link to the checklist" on the line chip. */
  | { type: 'unlinkEssential' };

/* ------------------------------------------------------------------ */
/* Export file                                                         */
/* ------------------------------------------------------------------ */

export const EXPORT_FORMAT = 'myprepstock-backup';
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportFileV1 {
  format: typeof EXPORT_FORMAT;
  formatVersion: 1;
  /** Dexie schema version the data was read from. */
  schemaVersion: number;
  appVersion: string;
  kind: 'export' | 'snapshot';
  exportedAt: IsoInstant;
  deviceId: Id;
  counts: Record<SyncedTable, number>;
  /** Every row of every synced table, tombstones included. */
  data: {
    household: Household[];
    pets: Pet[];
    settings: Settings[];
    categories: Category[];
    locations: Location[];
    products: Product[];
    batches: Batch[];
    stockEvents: StockEvent[];
    kitReviews: KitReview[];
    /** Schema version 3 (label check). Older files have none; the lift adds an empty list. */
    labelCorrections: LabelCorrection[];
    /** Schema version 4 (shopping list). Older files have none; the lift adds an empty list. */
    shoppingItems: ShoppingItem[];
  };
}

export type ConflictRule = 'keepNewest' | 'keepBoth';

export interface ImportPreview {
  fileName: string;
  fileKind: 'json' | 'csv';
  createdAt: IsoInstant | null;
  productCount: number;
  unchanged: Array<{ productId: Id; name: string }>;
  added: Array<{ name: string }>;
  conflicts: Array<{ productId: Id; name: string; reason: 'quantity' | 'details' | 'both' }>;
  /** True when this device has no inventory, so household and settings are restored too. */
  restoresSettings: boolean;
  /**
   * G 6 rule 4: bags matched by id whose settings Keep newest takes from the file ("Bag settings for
   * Go-bag come from the file."). Absent when there are none.
   */
  bagSettings?: Array<{ locationId: Id; name: string | null; nameKey: string | null }>;
  /**
   * Owner decision, 27 Nov 2026: the file is from an older schema version and a matched row here has
   * go-bag or label-check settings the file predates; they are kept. Absent otherwise.
   */
  keepsNewerFields?: true;
  /** shopping-list.md SL 9.3: shopping list rows the file adds ("Also adds 3 shopping list items."). */
  shoppingAdded?: number;
}

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

export const DEFAULT_SETTINGS: Omit<Settings, keyof SyncFields | 'language' | 'countryPresetId'> = {
  targetDays: 7,
  waterMlPerPersonPerDay: 3000,
  kcalPerAdultPerDay: 2000,
  kcalPerChildPerDay: 1400,
  alertThresholds: [
    { days: 90, enabled: true },
    { days: 30, enabled: true },
    { days: 7, enabled: true },
  ],
  remindersEnabled: false,
  notificationTime: '09:00',
  kitReviewEnabled: true,
  kitReviewIntervalMonths: 6,
  waterRotationMonths: 6,
  unitSystem: 'metric',
  appearance: 'system',
  lookupEnabled: true,
  onboardingCompletedAt: null,
  lastUsedLocationId: null,
};
