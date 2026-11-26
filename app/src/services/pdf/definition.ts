// SPDX-License-Identifier: GPL-3.0-only
// The pdfmake document definition of the A4 inventory sheet (docs/architecture.md 10.6; artboard
// Print-Sheet). A pure function of the data snapshot, today's date and the language: it reads no
// clock and renders nothing, so a snapshot test can pin every line. The renderer (render.ts) is a
// separate lazy chunk.
//
// Light only, whatever the app theme: the sheet is made for paper. Statuses are words, never colour.
// Numbers and dates come from i18n/format (architecture 14.4); strings from the `pdf` namespace.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Content, ContentTable, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { dueInfo } from '../../domain/expiry';
import { essentialsStatus } from '../../domain/essentials';
import { bagUnit, computeBagReadiness, computeHomeReadiness, homeCountedBatches, liveBags } from '../../domain/bag';
import type {
  Batch,
  DueInfo,
  EssentialStatus,
  Language,
  LocalDate,
  Location,
  Product,
} from '../../domain/types';
import i18n from '../../i18n';
import {
  formatDate,
  formatDays,
  formatList,
  formatNumber,
  joinSentences,
} from '../../i18n/format';
import { getPreset } from '../../presets';
import type { InventorySnapshot } from '../../data/queries';

/** Everything the sheet shows, read once by the service. */
export interface SheetInput {
  snapshot: InventorySnapshot;
  today: LocalDate;
  /** The instant the sheet was made (document metadata only). */
  now: Date;
  language: Language;
}

/** A translate function for run-time keys of the `pdf`, `units`, `locations` and `presets` namespaces. */
type Translate = (key: string, options?: Record<string, unknown>) => string;

function translator(language: Language): Translate {
  return i18n.getFixedT(language) as unknown as Translate;
}

/** Page: A4 portrait with 15 mm margins (docs/architecture.md 10.6). */
const MARGIN = 42.5;
const INK = '#111111';
const QUIET = '#444444';
const RULE = '#777777';

/** The status word of a row (`EXPIRED`, `SOON`) or `null`. */
export type RowStatus = 'expired' | 'soon' | null;

export interface SheetRow {
  batch: Batch;
  product: Product;
  due: DueInfo;
}

export function statusOf(due: DueInfo): RowStatus {
  if (due.bucket === 'expired') return 'expired';
  if (due.bucket === 'd7' || due.bucket === 'd30') return 'soon';
  return null;
}

/** "2 adults, 1 child, 1 dog": zero counts are left out. */
function householdLine(t: Translate, input: SheetInput): string {
  const { household, pets } = input.snapshot;
  const count = (type: 'dog' | 'cat' | 'other') => pets.filter((p) => p.type === type).length;
  const parts: Array<[string, number]> = [
    ['pdf:household.adults', household.adults],
    ['pdf:household.children', household.children],
    ['pdf:household.dog', count('dog')],
    ['pdf:household.cat', count('cat')],
    ['pdf:household.otherPet', count('other')],
  ];
  return formatList(
    parts.filter(([, n]) => n > 0).map(([key, n]) => t(key, { count: n })),
    'enumeration',
    input.language,
  );
}

function locationName(t: Translate, location: Pick<Location, 'name' | 'nameKey'>): string {
  return location.name ?? t(`locations:${location.nameKey ?? ''}`);
}

/** "Pantry"; a bag: "Go-bag (bag) · Hall, by the front door" (G 9 rule 2). */
function tableHeading(t: Translate, location: Location): string {
  if (!location.isBag || location.deletedAt !== null) return locationName(t, location);
  const heading = t('pdf:table.bagHeading', { bag: locationName(t, location) });
  return location.keptIn ? t('pdf:table.bagPlace', { heading, place: location.keptIn }) : heading;
}

function unitName(t: Translate, product: Pick<Product, 'unit' | 'unitLabel'>, count: number): string {
  if (product.unit === 'custom') return product.unitLabel ?? '';
  return t(`units:${product.unit}`, { count });
}

/** Item, quantity, unit, expiry, status, check: one row per batch (10.6.3). */
function itemName(t: Translate, row: SheetRow): string {
  const { product, batch } = row;
  if (product.kind === 'waterContainer' && batch.filledOn !== null) {
    return t('pdf:row.selfFilled', { name: product.name, date: formatDate(batch.filledOn) });
  }
  return product.name;
}

function expiryText(t: Translate, due: DueInfo): string {
  if (due.dueDate === null) return t('pdf:row.noExpiry');
  const date = formatDate(due.dueDate);
  return due.kind === 'refill' ? t('pdf:row.refillBy', { date }) : date;
}

/** Due date ascending, undated last, then name (10.6.4). */
export function compareRows(language: Language) {
  return (a: SheetRow, b: SheetRow): number => {
    if (a.due.dueDate !== b.due.dueDate) {
      if (a.due.dueDate === null) return 1;
      if (b.due.dueDate === null) return -1;
      return a.due.dueDate < b.due.dueDate ? -1 : 1;
    }
    const byName = a.product.name.localeCompare(b.product.name, language);
    if (byName !== 0) return byName;
    return a.batch.id < b.batch.id ? -1 : a.batch.id > b.batch.id ? 1 : 0;
  };
}

export interface LocationGroup {
  location: Location;
  rows: SheetRow[];
}

/** Locations in `sortOrder`, without live batches omitted; rows in sheet order. */
export function groupRows(input: SheetInput): LocationGroup[] {
  const { snapshot, today, language } = input;
  const products = new Map(snapshot.products.map((p) => [p.id, p]));
  const rowsByLocation = new Map<string, SheetRow[]>();
  for (const batch of snapshot.batches) {
    const product = products.get(batch.productId);
    if (!product || batch.deletedAt !== null || batch.quantity < 1) continue;
    const due = dueInfo(batch, product, snapshot.settings, today);
    const list = rowsByLocation.get(batch.locationId) ?? [];
    list.push({ batch, product, due });
    rowsByLocation.set(batch.locationId, list);
  }
  const compare = compareRows(language);
  return [...snapshot.locations]
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .flatMap((location) => {
      const rows = rowsByLocation.get(location.id);
      return rows && rows.length > 0 ? [{ location, rows: rows.sort(compare) }] : [];
    });
}

/** The two header lines (10.6.1). */
export function headerLines(input: SheetInput): { household: string; cover: string } {
  const t = translator(input.language);
  const { snapshot, today } = input;
  // Go-bag G 9 rule 1: line 2 uses home-counted figures.
  const readiness = computeHomeReadiness({ ...snapshot, today });
  const liveBatches = snapshot.batches.filter((b) => b.deletedAt === null && b.quantity >= 1);
  const stocked = new Set(liveBatches.map((b) => b.productId));
  const products = snapshot.products.filter((p) => stocked.has(p.id)).length;

  const litres = (ml: number) => formatNumber(ml / 1000, { maximumFractionDigits: 1 });
  const days = (value: number | null) =>
    value === null ? '' : t('pdf:header.daysPart', { value: formatDays(value) });
  const parts = [
    joinSentences(
      [
        t('pdf:header.water', {
          stock: litres(readiness.water.stock),
          target: litres(readiness.water.target),
        }),
        days(readiness.water.days),
      ],
      input.language,
    ),
    joinSentences(
      [
        t('pdf:header.food', {
          stock: formatNumber(Math.round(readiness.food.stock)),
          target: formatNumber(Math.round(readiness.food.target)),
        }),
        days(readiness.food.days),
      ],
      input.language,
    ),
    t('pdf:header.counts', { products, batches: liveBatches.length }),
  ];
  return {
    household: t('pdf:header.household', {
      household: householdLine(t, input),
      days: snapshot.settings.targetDays,
      date: formatDate(today),
    }),
    cover: parts.join(' · '),
  };
}

/** The checklist lines that are not met, as "Radio (0 of 1)"; the water and food lines name no count. */
export function missingEssentials(input: SheetInput): string[] {
  const t = translator(input.language);
  const { snapshot, today } = input;
  const readiness = computeHomeReadiness({ ...snapshot, today });
  const statuses: EssentialStatus[] = essentialsStatus(
    getPreset(snapshot.settings.countryPresetId).essentials,
    snapshot.household,
    snapshot.products,
    homeCountedBatches(snapshot.batches, snapshot.locations),
    readiness,
  );
  return statuses
    .filter((s) => !s.met)
    .map((s) => {
      const label = t(`presets:${s.item.labelKey}`);
      return s.item.rule.kind === 'linkedProducts'
        ? t('pdf:missing.item', { label, have: formatNumber(s.have), needed: formatNumber(s.needed) })
        : label;
    });
}

/**
 * Go-bag G 9: one header line per live bag ("Go-bag: 8 of 72 hours · Water 3 of 27 L · Food 2,700
 * of 16,200 kcal · Kit 3 of 11") and, after the tables, its missing kit lines.
 */
export function bagLines(input: SheetInput): { header: string; missing: string | null }[] {
  const t = translator(input.language);
  const { snapshot, today } = input;
  const kit = getPreset(snapshot.settings.countryPresetId).kit;
  const litres = (ml: number) => formatNumber(ml / 1000, { maximumFractionDigits: 1 });
  return liveBags(snapshot.locations).map((bag) => {
    const r = computeBagReadiness(bag, { ...snapshot, kit, today });
    const unit = bagUnit(r.targetHours);
    const covered = unit === 'days' ? Math.floor((r.coverHours ?? 0) / 24) : (r.coverHours ?? 0);
    const target = unit === 'days' ? r.targetHours / 24 : r.targetHours;
    const values = {
      bag: locationName(t, bag),
      covered: formatNumber(covered),
      target: t(unit === 'days' ? 'pdf:bag.days' : 'pdf:bag.hours', { count: target }),
      water: t('pdf:bag.water', { stock: litres(r.water.stock), target: litres(r.water.target) }),
      food: t('pdf:bag.food', { stock: formatNumber(r.food.stock), target: formatNumber(r.food.target) }),
    };
    const header = r.kit
      ? t('pdf:header.bag', { ...values, met: formatNumber(r.kit.met), total: formatNumber(r.kit.total) })
      : t('pdf:header.bagNoKit', values);
    const gaps = (r.kit?.statuses ?? [])
      .filter((st) => !st.met)
      .map((st) => t('pdf:missing.item', { label: t(`presets:${st.item.labelKey}`), have: formatNumber(st.have), needed: formatNumber(st.needed) }));
    return { header, missing: gaps.length > 0 ? t('pdf:bag.missing', { bag: values.bag, items: gaps.join(' · ') }) : null };
  });
}

const bold = (text: string) => ({ text, bold: true });

function headerRow(t: Translate): TableCell[] {
  const h = (key: string, alignment: 'left' | 'right' = 'left'): TableCell => ({
    text: t(`pdf:columns.${key}`),
    bold: true,
    alignment,
    style: 'th',
  });
  return [h('item'), h('qty', 'right'), h('unit'), h('expiry'), h('status'), h('check', 'right')];
}

/** The empty box to tick by hand. A new object per row: pdfmake writes layout results into nodes. */
const checkBox = (): TableCell => ({
  canvas: [{ type: 'rect', x: 0, y: 0, w: 14, h: 14, lineWidth: 1.2, lineColor: INK }],
  margin: [14, 1, 0, 0],
});

function dataRow(t: Translate, row: SheetRow): TableCell[] {
  const status = statusOf(row.due);
  const quantity = row.batch.quantity;
  return [
    { text: itemName(t, row) },
    { text: formatNumber(quantity), alignment: 'right' },
    { text: unitName(t, row.product, quantity) },
    { text: expiryText(t, row.due) },
    status === null
      ? { text: '' }
      : { text: t(status === 'expired' ? 'pdf:legend.expired' : 'pdf:legend.soon'), bold: true },
    checkBox(),
  ];
}

/**
 * One table per location. Its first row is the location name (spanning every column) and its
 * second the column titles: both are header rows, so a table that runs onto another page repeats
 * them there (10.6.7), and `keepWithHeaderRows` keeps the heading with at least its first two rows.
 */
function locationTable(t: Translate, group: LocationGroup): ContentTable {
  const heading: TableCell[] = [
    { text: tableHeading(t, group.location), style: 'h2', colSpan: 6 },
    ...Array.from({ length: 5 }, (): TableCell => ({ text: '' })),
  ];
  return {
    table: {
      headerRows: 2,
      keepWithHeaderRows: 2,
      dontBreakRows: true,
      widths: ['*', 32, 76, 118, 60, 44],
      body: [heading, headerRow(t), ...group.rows.map((row) => dataRow(t, row))],
    },
    layout: {
      hLineWidth: (i) => (i <= 1 ? 0 : i === 2 ? 1.5 : 0.75),
      vLineWidth: () => 0,
      hLineColor: (i) => (i === 2 ? INK : RULE),
      paddingLeft: () => 0,
      paddingRight: (i) => (i === 5 ? 0 : 8),
      paddingTop: (i) => (i === 0 ? 18 : 4),
      paddingBottom: (i) => (i === 0 ? 2 : 4),
    },
  };
}

function legend(t: Translate, input: SheetInput): Content {
  const soonDays = input.snapshot.settings.alertThresholds[1].days;
  return {
    margin: [0, 12, 0, 0],
    table: {
      widths: ['*'],
      body: [
        [
          {
            text: [
              bold(t('pdf:legend.expired')),
              ` = ${t('pdf:legend.expiredText')} `,
              bold(t('pdf:legend.soon')),
              ` = ${t('pdf:legend.soonText', { days: soonDays })} `,
              t('pdf:legend.tick'),
            ],
            lineHeight: 1.25,
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.75,
      vLineWidth: () => 0.75,
      hLineColor: () => INK,
      vLineColor: () => INK,
      paddingLeft: () => 9,
      paddingRight: () => 9,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
  };
}

export function buildInventoryDefinition(input: SheetInput): TDocumentDefinitions {
  const t = translator(input.language);
  const lines = headerLines(input);
  const missing = missingEssentials(input);
  const groups = groupRows(input);
  const bags = bagLines(input);

  const content: Content[] = [
    { text: t('pdf:title'), style: 'h1' },
    { text: lines.household, margin: [0, 8, 0, 0] },
    { text: lines.cover, margin: [0, 4, 0, 0] },
    ...bags.map((b): Content => ({ text: b.header, margin: [0, 4, 0, 0] })),
    legend(t, input),
  ];
  for (const group of groups) {
    content.push(locationTable(t, group));
  }
  if (missing.length > 0) {
    content.push({ text: t('pdf:missing.title'), style: 'h2', margin: [0, 18, 0, 4] });
    content.push({ text: missing.join(' · ') });
  }
  for (const b of bags) if (b.missing) content.push({ text: b.missing, margin: [0, 8, 0, 0] });

  return {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [MARGIN, MARGIN, MARGIN, 56],
    info: { title: t('pdf:docTitle'), creator: 'MyPrepstock', creationDate: input.now },
    defaultStyle: { font: 'Roboto', fontSize: 12, lineHeight: 1.15, color: INK },
    styles: {
      h1: { fontSize: 22, bold: true },
      h2: { fontSize: 15, bold: true },
      th: { fontSize: 12 },
    },
    content,
    footer: (currentPage: number, pageCount: number): Content => ({
      margin: [MARGIN, 14, MARGIN, 0],
      columns: [
        {
          text: joinSentences([t('pdf:footer.madeWith'), t('pdf:footer.off')], input.language),
          fontSize: 10,
          color: QUIET,
        },
        {
          text: t('pdf:footer.page', { page: currentPage, pages: pageCount }),
          fontSize: 10,
          color: QUIET,
          alignment: 'right',
          width: 'auto',
        },
      ],
      columnGap: 12,
    }),
  };
}
