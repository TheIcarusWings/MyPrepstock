// SPDX-License-Identifier: GPL-3.0-only
// The A4 shopping list (docs/design/shopping-list.md SL 10, artboard 140): the inventory sheet's page
// frame, fonts and footer (definition.ts), with one table per aisle. Columns: Got (an empty box), Item,
// Qty, Unit, Why. Light only; words, never colour. A pure function of the worked-out lines, the
// snapshot, today and the language. Japanese and Chinese print it as HTML (printHtml.ts), like the
// inventory sheet.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Content, ContentTable, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { shopOrder, type ShoppingLine } from '../../domain/shopping';
import type { Language, LocalDate } from '../../domain/types';
import i18n from '../../i18n';
import { formatDate, formatKcal, formatList, formatMass, formatNumber, formatVolume, joinSentences } from '../../i18n/format';
import { aisleName, amountParts, lineName, type LineContext } from '../../i18n/shopping';
import type { InventorySnapshot } from '../../data/queries';

export interface ShoppingSheetInput {
  snapshot: InventorySnapshot;
  lines: readonly ShoppingLine[];
  today: LocalDate;
  now: Date;
  language: Language;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

const MARGIN = 42.5;
const INK = '#111111';
const QUIET = '#444444';
const RULE = '#777777';

/** "2 adults, 1 child, 1 dog" (the inventory sheet's household line). */
function householdLine(t: Translate, input: ShoppingSheetInput): string {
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

/** One short reason per line (SL 10 item 2). */
export function whyText(line: ShoppingLine, t: Translate, input: ShoppingSheetInput): string {
  const bagName = (id: string | null) => {
    const bag = input.snapshot.locations.find((l) => l.id === id);
    return bag ? (bag.name ?? t(`locations:${bag.nameKey ?? ''}`)) : '';
  };
  if (line.gap) {
    const short = line.gap.toBuy;
    if (line.gap.resource === 'water') return t('pdf:shopping.why.water', { amount: formatVolume(short) });
    if (line.gap.resource === 'food') return t('pdf:shopping.why.food', { amount: formatKcal(short) });
    return t('pdf:shopping.why.petFood', { amount: formatMass(short) });
  }
  if (line.rep) {
    const date = formatDate(line.rep.urgent.dueDate as string);
    const count = formatNumber(line.count ?? 0);
    return (line.rep.urgent.daysLeft ?? 0) < 0
      ? t('pdf:shopping.why.replaced', { count, date })
      : t('pdf:shopping.why.replaces', { count, date });
  }
  if (line.kind === 'essential') {
    return line.section === 'bag' ? t('pdf:shopping.why.kit', { bag: bagName(line.bagId) }) : t('pdf:shopping.why.checklist');
  }
  return t('pdf:shopping.why.yours');
}

const checkBox = (): TableCell => ({
  canvas: [{ type: 'rect', x: 0, y: 0, w: 14, h: 14, lineWidth: 1.2, lineColor: INK }],
  margin: [0, 1, 0, 0],
});

function aisleTable(t: Translate, heading: string, rows: TableCell[][]): ContentTable {
  const h = (key: string, alignment: 'left' | 'right' = 'left'): TableCell => ({
    text: t(`pdf:shopping.col.${key}`),
    bold: true,
    alignment,
    style: 'th',
  });
  return {
    table: {
      headerRows: 2,
      keepWithHeaderRows: 2,
      dontBreakRows: true,
      widths: [36, '*', 40, 70, 150],
      body: [
        [{ text: heading, style: 'h2', colSpan: 5 }, ...Array.from({ length: 4 }, (): TableCell => ({ text: '' }))],
        [h('got'), h('item'), h('qty', 'right'), h('unit'), h('why')],
        ...rows,
      ],
    },
    layout: {
      hLineWidth: (i) => (i <= 1 ? 0 : i === 2 ? 1.5 : 0.75),
      vLineWidth: () => 0,
      hLineColor: (i) => (i === 2 ? INK : RULE),
      paddingLeft: () => 0,
      paddingRight: (i) => (i === 4 ? 0 : 8),
      paddingTop: (i) => (i === 0 ? 18 : 4),
      paddingBottom: (i) => (i === 0 ? 2 : 4),
    },
  };
}

export function buildShoppingDefinition(input: ShoppingSheetInput): TDocumentDefinitions {
  const t = i18n.getFixedT(input.language) as unknown as Translate;
  const { snapshot } = input;
  const ctx: LineContext = { t, products: snapshot.products, unitSystem: snapshot.settings.unitSystem, language: input.language };
  const open = input.lines.filter((l) => !l.checked && !l.leftOut);
  const groups = shopOrder(open, snapshot.categories, (l) => lineName(l, ctx), input.language);
  const content: Content[] = [
    { text: t('pdf:shopping.title'), style: 'h1' },
    {
      text: t('pdf:shopping.household', {
        household: householdLine(t, input),
        days: snapshot.settings.targetDays,
        date: formatDate(input.today),
      }),
      margin: [0, 8, 0, 0],
    },
    { text: open.length > 0 ? t('pdf:shopping.lead', { count: open.length }) : t('pdf:shopping.empty'), margin: [0, 4, 0, 0] },
  ];
  for (const g of groups) {
    const category = snapshot.categories.find((c) => c.id === g.categoryId);
    const rows = g.lines.map((line): TableCell[] => {
      const amount = amountParts(line, ctx);
      return [
        checkBox(),
        { text: lineName(line, ctx) },
        { text: amount?.value ?? '', alignment: 'right' },
        { text: amount?.unit ?? '' },
        { text: whyText(line, t, input) },
      ];
    });
    content.push(aisleTable(t, aisleName(category, t), rows));
  }
  return {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [MARGIN, MARGIN, MARGIN, 56],
    info: { title: t('pdf:shopping.docTitle'), creator: 'MyPrepstock', creationDate: input.now },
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
