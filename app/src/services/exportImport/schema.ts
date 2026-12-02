// SPDX-License-Identifier: GPL-3.0-only
// The JSON Schema (draft 2020-12) of the export file `myprepstock-backup` v1 (docs/architecture.md
// 10.5.1, ADR-0007), written by hand from domain/types.ts. It is published in the repository as
// docs/export-format.schema.json (a test keeps the two identical; `npm run gen:schema` rewrites the
// file) and used by the import validator. No imports: scripts/gen-export-schema.mjs loads this file
// directly.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Language } from '../../domain/languages';
import type { JsonSchema } from './jsonSchema';

/** domain/languages.ts LANGUAGE_CODES, written out (this file has no runtime imports). */
const LANGUAGE_CODES = ['en', 'pt-PT', 'es', 'fr', 'de', 'it', 'pl', 'ru', 'ja', 'zh-Hans'] as const;
// Compile-time check that the list above is exactly the locale model's.
const languagesMatch: [Language] extends [(typeof LANGUAGE_CODES)[number]] ? true : never = true;
void languagesMatch;

const ref = (name: string): JsonSchema => ({ $ref: `#/$defs/${name}` });
const int = (minimum: number, maximum?: number): JsonSchema =>
  maximum === undefined ? { type: 'integer', minimum } : { type: 'integer', minimum, maximum };
const intOrNull = (minimum: number, maximum: number): JsonSchema => ({
  type: ['integer', 'null'],
  minimum,
  maximum,
});
const text = (maxLength: number, minLength = 1): JsonSchema => ({ type: 'string', minLength, maxLength });
const textOrNull = (maxLength: number): JsonSchema => ({ type: ['string', 'null'], minLength: 1, maxLength });
const oneOf = (...values: string[]): JsonSchema => ({ type: 'string', enum: values });

/** Row object: every property required, nothing else allowed. */
function row(properties: Record<string, JsonSchema>): JsonSchema {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const sync = {
  id: ref('Id'),
  createdAt: ref('Instant'),
  updatedAt: ref('Instant'),
  deletedAt: ref('InstantOrNull'),
};

const UNITS = [
  'unit', 'bottle', 'can', 'carton', 'pack', 'jar', 'bar', 'bag', 'box',
  'tablet', 'kit', 'cartridge', 'battery', 'roll', 'container', 'custom',
];
const ILLUSTRATIONS = [
  'goBag', 'waterTank', 'bottledWater', 'cans', 'riceBucket', 'firstAidKit',
  'batteries', 'headlamp', 'radio', 'stove', 'waterFilter', 'clipboard',
  'petFood', 'toolbox',
];
const TABLES = [
  'household', 'pets', 'settings', 'categories', 'locations',
  'products', 'batches', 'stockEvents', 'kitReviews', 'labelCorrections', 'shoppingItems',
];
// Schema version 3 (label check, docs/design/label-check.md §5): where each readiness number came
// from, the net/drained kind, the check date and the kept flags.
const SOURCE_OR_NULL: JsonSchema = { type: ['string', 'null'], enum: ['off', 'user', 'label', 'preset', null] };
const FLAG_IDS = [
  'missingSize', 'unitMismatch', 'multipack', 'twoWeights', 'sizeOutlier',
  'missingEnergy', 'waterHasEnergy', 'maybeKj', 'energyImpossible', 'energyEqualsSize',
  'perPackEqualsPer100', 'perPackDisagrees', 'densityOutOfClass',
];
const labelFields = (): Record<string, JsonSchema> => ({
  sizeSource: SOURCE_OR_NULL,
  energySource: SOURCE_OR_NULL,
  massKind: { type: ['string', 'null'], enum: ['net', 'drained', null] },
  checkedAt: ref('InstantOrNull'),
  dismissedFlags: { type: 'array', items: { type: 'string', enum: FLAG_IDS } },
});

const dataProperties: Record<string, JsonSchema> = {};
const countProperties: Record<string, JsonSchema> = {};
for (const table of TABLES) {
  dataProperties[table] = { type: 'array', items: ref(`row_${table}`) };
  countProperties[table] = int(0);
}

export const EXPORT_SCHEMA: JsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://github.com/TheIcarusWings/MyPrepstock/blob/main/docs/export-format.schema.json',
  title: 'MyPrepstock backup file (myprepstock-backup, formatVersion 1)',
  description:
    'Every row of every synced store, tombstones included. Written by Export and by the automatic safety copy; read by Import and Restore.',
  ...row({
    format: { const: 'myprepstock-backup' },
    formatVersion: { const: 1 },
    schemaVersion: int(1),
    appVersion: text(40),
    kind: oneOf('export', 'snapshot'),
    exportedAt: ref('Instant'),
    deviceId: ref('Id'),
    counts: row(countProperties),
    data: row(dataProperties),
  }),
  $defs: {
    // Ids are letters, digits, `_` and `-` (UUIDv7 and the seeded ids): never a formula, a path
    // separator or a query character (m2).
    Id: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' },
    IdOrNull: { type: ['string', 'null'], pattern: '^[A-Za-z0-9_-]{1,64}$' },
    Instant: {
      type: 'string',
      pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,3})?Z$',
    },
    InstantOrNull: {
      type: ['string', 'null'],
      pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,3})?Z$',
    },
    LocalDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    LocalDateOrNull: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    TimeOfDay: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },

    row_household: row({
      ...sync,
      id: { const: 'household' },
      adults: int(0, 20),
      children: int(0, 20),
    }),
    row_pets: row({
      ...sync,
      type: oneOf('dog', 'cat', 'other'),
      name: textOrNull(40),
      waterMlPerDay: int(0, 20000),
      foodGPerDay: int(0, 10000),
      sortOrder: int(0),
    }),
    row_settings: row({
      ...sync,
      id: { const: 'settings' },
      targetDays: int(1, 365),
      waterMlPerPersonPerDay: int(500, 20000),
      kcalPerAdultPerDay: int(500, 6000),
      kcalPerChildPerDay: int(300, 6000),
      alertThresholds: {
        type: 'array',
        minItems: 3,
        maxItems: 3,
        items: row({ days: int(1, 365), enabled: { type: 'boolean' } }),
      },
      remindersEnabled: { type: 'boolean' },
      notificationTime: ref('TimeOfDay'),
      kitReviewEnabled: { type: 'boolean' },
      kitReviewIntervalMonths: int(1, 24),
      waterRotationMonths: int(1, 24),
      unitSystem: oneOf('metric', 'imperial'),
      language: oneOf(...LANGUAGE_CODES),
      appearance: oneOf('system', 'light', 'dark'),
      lookupEnabled: { type: 'boolean' },
      countryPresetId: text(40),
      onboardingCompletedAt: ref('InstantOrNull'),
      lastUsedLocationId: ref('IdOrNull'),
    }),
    row_categories: row({
      ...sync,
      builtIn: { type: 'boolean' },
      nameKey: textOrNull(40),
      name: textOrNull(40),
      role: oneOf('water', 'food', 'petFood', 'other'),
      illustrationId: { type: 'string', enum: ILLUSTRATIONS },
      sortOrder: int(0),
    }),
    row_locations: row({
      ...sync,
      nameKey: textOrNull(40),
      name: textOrNull(40),
      sortOrder: int(0),
      // Schema version 2: the go-bag fields (docs/design/go-bag.md G 2.1), all required.
      isBag: { type: 'boolean' },
      bagType: oneOf('home', 'car'),
      keptIn: textOrNull(60),
      targetHours: int(1, 720),
      // null = the whole household; the object rules apply only to an object.
      people: {
        type: ['object', 'null'],
        additionalProperties: false,
        required: ['adults', 'children'],
        properties: { adults: int(0, 20), children: int(0, 20) },
      },
      includePets: { type: 'boolean' },
      countsTowardHome: { type: 'boolean' },
      checklist: oneOf('preset', 'none'),
    }),
    row_products: row({
      ...sync,
      barcode: { type: ['string', 'null'], pattern: '^\\d{8,14}$' },
      name: text(120),
      brand: textOrNull(80),
      categoryId: ref('Id'),
      kind: oneOf('standard', 'waterContainer'),
      unit: { type: 'string', enum: UNITS },
      unitLabel: textOrNull(20),
      volumeMl: intOrNull(1, 1_000_000),
      massG: intOrNull(1, 1_000_000),
      kcalPerUnit: intOrNull(0, 100_000),
      kcalPer100: { type: ['number', 'null'], minimum: 0, maximum: 900 },
      kcalBasis: { type: ['string', 'null'], enum: ['g', 'ml', null] },
      usualLocationId: ref('IdOrNull'),
      source: oneOf('off', 'manual', 'preset'),
      needsDetails: { type: 'integer', enum: [0, 1] },
      suggestionState: oneOf('none', 'available', 'applied', 'dismissed'),
      petType: { type: ['string', 'null'], enum: ['dog', 'cat', 'other', null] },
      essentialId: textOrNull(64),
      notes: textOrNull(2000),
      ...labelFields(),
    }),
    row_batches: row({
      ...sync,
      productId: ref('Id'),
      quantity: int(0),
      expiryDate: ref('LocalDateOrNull'),
      expiryPrecision: oneOf('day', 'month', 'none'),
      locationId: ref('Id'),
      filledOn: ref('LocalDateOrNull'),
      snoozedUntil: ref('LocalDateOrNull'),
    }),
    row_stockEvents: row({
      ...sync,
      groupId: ref('Id'),
      productId: ref('Id'),
      batchId: ref('Id'),
      type: oneOf('add', 'use', 'replace', 'donate', 'discard', 'refill', 'move', 'adjust', 'import'),
      quantityDelta: { type: 'integer' },
      quantityBefore: int(0),
      locationId: ref('Id'),
      expiryDate: ref('LocalDateOrNull'),
      filledOn: ref('LocalDateOrNull'),
      previousFilledOn: ref('LocalDateOrNull'),
      previousLocationId: ref('IdOrNull'),
      // Schema version 3: the date before a batch edit or merge, for Undo (label-check.md §6.5).
      previousExpiryDate: ref('LocalDateOrNull'),
      previousExpiryPrecision: { type: ['string', 'null'], enum: ['day', 'month', 'none', null] },
      occurredAt: ref('Instant'),
    }),
    row_kitReviews: row({
      ...sync,
      startedOn: ref('LocalDate'),
      completedOn: ref('LocalDateOrNull'),
      checkIds: { type: 'array', minItems: 1, items: text(80) },
      done: { type: 'object', additionalProperties: ref('Instant') },
      note: textOrNull(2000),
    }),
    // Schema version 3: one row per barcode; the id is the barcode (label-check.md §5.2).
    row_labelCorrections: row({
      ...sync,
      id: { type: 'string', pattern: '^\\d{8,14}$' },
      barcode: { type: 'string', pattern: '^\\d{8,14}$' },
      volumeMl: intOrNull(1, 1_000_000),
      massG: intOrNull(1, 1_000_000),
      kcalPerUnit: intOrNull(0, 100_000),
      kcalPer100: { type: ['number', 'null'], minimum: 0, maximum: 900 },
      kcalBasis: { type: ['string', 'null'], enum: ['g', 'ml', null] },
      packCount: intOrNull(2, 99),
      ...labelFields(),
    }),
    // Schema version 4: the shopping list's stored lines (docs/design/shopping-list.md SL 9.1). An
    // `auto` row's id is its line id (`water_home`, `rep_<productId>`, `ess_<essentialId>`).
    row_shoppingItems: row({
      ...sync,
      kind: oneOf('manual', 'product', 'auto'),
      name: textOrNull(120),
      categoryId: ref('IdOrNull'),
      productId: ref('IdOrNull'),
      anyProduct: { type: 'integer', enum: [0, 1] },
      quantity: intOrNull(1, 9999),
      replacesBatchId: ref('IdOrNull'),
      checkedAt: ref('InstantOrNull'),
      leftOut: { type: 'integer', enum: [0, 1] },
    }),
  },
};
