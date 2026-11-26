// SPDX-License-Identifier: GPL-3.0-only
// First run (docs/architecture.md 6.1): in one transaction, if `meta.initialisedAt` is missing, write
// the device id, the 7 built-in categories, the 4 seeded locations, default settings and household,
// and the default notification and snapshot meta. Seeded rows carry the epoch as createdAt and
// updatedAt so any real edit on any device wins a later merge. Each seeded row is logged.
import {
  DEFAULT_SETTINGS,
  HOUSEHOLD_ID,
  LOCATION_BAG_DEFAULTS,
  SETTINGS_ID,
  type Category,
  type CategoryRole,
  type Household,
  type IllustrationId,
  type Language,
  type Location,
  type MetaRow,
  type MetaValues,
  type Settings,
  type SyncedTable,
} from '../domain/types';
import { matchLanguage, SHIPPED_LANGUAGES } from '../domain/languages';
import { getClock, getDb, nextId } from './context';
import { runWrite } from './write';

export const SEED_INSTANT = '1970-01-01T00:00:00.000Z';

const seedStamps = (id: string) => ({ id, createdAt: SEED_INSTANT, updatedAt: SEED_INSTANT, deletedAt: null });

const CATEGORY_SEED: Array<[string, string, CategoryRole, IllustrationId]> = [
  ['cat_water', 'water', 'water', 'bottledWater'],
  ['cat_food', 'food', 'food', 'cans'],
  ['cat_medicine', 'medicine', 'other', 'firstAidKit'],
  ['cat_light_power', 'lightPower', 'other', 'headlamp'],
  ['cat_fuel_cooking', 'fuelCooking', 'other', 'stove'],
  ['cat_pets', 'pets', 'petFood', 'petFood'],
  ['cat_tools_other', 'toolsOther', 'other', 'toolbox'],
];

const LOCATION_SEED: Array<[string, string]> = [
  ['loc_pantry', 'pantry'],
  ['loc_garage', 'garage'],
  ['loc_go_bag', 'goBag'],
  ['loc_bathroom', 'bathroom'],
];

export function seedCategories(): Category[] {
  return CATEGORY_SEED.map(([id, nameKey, role, illustrationId], sortOrder) => ({
    ...seedStamps(id),
    builtIn: true,
    nameKey,
    name: null,
    role,
    illustrationId,
    sortOrder,
  }));
}

export function seedLocations(): Location[] {
  // Schema version 2: every location carries the bag fields; none is a bag until onboarding
  // ("Do you keep a go-bag?") or Settings flags one (go-bag G 2.3 rule 5).
  return LOCATION_SEED.map(([id, nameKey], sortOrder) => ({ ...seedStamps(id), nameKey, name: null, sortOrder, ...LOCATION_BAG_DEFAULTS }));
}

export interface SeedOptions {
  language?: Language;
  countryPresetId?: string;
  /** Device locales, most preferred first (defaults to navigator.languages). */
  locales?: readonly string[];
  /** The languages this build offers (i18n ENABLED_LANGUAGES); defaults to en and pt-PT. */
  languages?: readonly Language[];
}

function deviceLocales(): readonly string[] {
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
  if (nav?.languages && nav.languages.length > 0) return nav.languages;
  return nav?.language ? [nav.language] : [];
}

/**
 * §4.3 defaults: the nearest offered language (domain/languages.ts `matchLanguage`: `pt*` → pt-PT,
 * `es-MX` → es, …, else en); region PT → preset `pt` else `custom` (other countries use the custom
 * preset until researched, docs/presets.md).
 */
export function defaultsFromLocale(
  locales: readonly string[],
  languages: readonly Language[] = SHIPPED_LANGUAGES,
): { language: Language; countryPresetId: string } {
  const region = locales.map((l) => l.split(/[-_]/)[1]?.toUpperCase()).find((r) => r !== undefined);
  return { language: matchLanguage(locales, languages), countryPresetId: region === 'PT' ? 'pt' : 'custom' };
}

export function defaultSettings(options: SeedOptions = {}): Settings {
  const fromLocale = defaultsFromLocale(options.locales ?? deviceLocales(), options.languages);
  return {
    ...seedStamps(SETTINGS_ID),
    id: SETTINGS_ID,
    ...DEFAULT_SETTINGS,
    alertThresholds: [
      { ...DEFAULT_SETTINGS.alertThresholds[0] },
      { ...DEFAULT_SETTINGS.alertThresholds[1] },
      { ...DEFAULT_SETTINGS.alertThresholds[2] },
    ],
    language: options.language ?? fromLocale.language,
    countryPresetId: options.countryPresetId ?? fromLocale.countryPresetId,
  };
}

export function defaultHousehold(): Household {
  return { ...seedStamps(HOUSEHOLD_ID), id: HOUSEHOLD_ID, adults: 2, children: 0 };
}

export const DEFAULT_NOTIFICATION_STATE: MetaValues['notificationState'] = {
  prePermissionShownAt: null,
  prePermissionAnswer: null,
  lastReconciledAt: null,
  lastKnownPermission: 'prompt',
  truncated: false,
  scheduledZone: null,
};

export const DEFAULT_SNAPSHOT_META: MetaValues['snapshot'] = {
  lastWrittenAt: null,
  lastDailyOn: null,
  lastSeq: 0,
  lastError: null,
};

/** Seeds a new database. Returns true when it seeded, false when it was already initialised. */
export function seedIfNew(options: SeedOptions = {}): Promise<boolean> {
  return runWrite(async () => {
    const db = getDb();
    if (await db.meta.get('initialisedAt')) return false;
    const deviceId = nextId();
    const meta: MetaRow[] = [
      { key: 'deviceId', value: deviceId },
      { key: 'initialisedAt', value: getClock().now() },
      { key: 'notificationState', value: { ...DEFAULT_NOTIFICATION_STATE } },
      { key: 'snapshot', value: { ...DEFAULT_SNAPSHOT_META } },
    ];
    const rows: Array<[SyncedTable, { id: string }[]]> = [
      ['categories', seedCategories()],
      ['locations', seedLocations()],
      ['settings', [defaultSettings(options)]],
      ['household', [defaultHousehold()]],
    ];
    await db.meta.bulkPut(meta);
    for (const [table, list] of rows) {
      await db.table(table).bulkPut(list);
      await db.changeLog.bulkAdd(
        list.map((r) => ({ table, recordId: r.id, op: 'put' as const, at: SEED_INSTANT, deviceId })),
      );
    }
    return true;
  });
}
