// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — reads energy and net quantity out of OCR text from a food label (ADR-0009).
// Pure: text in, numbers out; no I/O. domain/labelRead.ts turns the result into the values the
// "Read from label" result screen offers for confirmation.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
//
// The extractor is deliberately keyword-and-number based rather than layout based: OCR engines
// return nutrition tables as lines in reading order, so a table row reads "Energy 1530 kJ /
// 366 kcal 459 kJ / 110 kcal 6%". Columns are assigned from the order of the column headers
// ("per 100 g", "per serving (30 g)", "per pack") that appear before the energy row.

export const KJ_PER_KCAL = 4.184;

/** Upper bounds for one 100 g or 100 ml: pure fat is about 900 kcal / 3,700 kJ. */
const MAX_KCAL_PER_100 = 900;
const MAX_KCAL_ANY = 20000;

export type LabelBasis = 'g' | 'ml';
export type LabelColumn = 'per100' | 'serving' | 'pack';

export type LabelWarning =
  /** No "per 100 g/ml" header was found; the first energy value was taken as per 100. */
  | 'per100Assumed'
  /** kJ and kcal on the same column disagree by more than rounding allows (2 kcal or 2.5 %); the kcal value was kept. */
  | 'energyMismatch'
  /** A value was outside the plausible range and was dropped. */
  | 'implausibleEnergy'
  /** No net-quantity keyword or ℮ mark was found; the quantity is a best guess. */
  | 'netQuantityGuessed'
  /** The net quantity was given in US units only and was converted. */
  | 'netQuantityConverted';

export interface LabelQuantity {
  /** Amount in grams or millilitres. */
  amount: number;
  unit: LabelBasis;
}

export interface LabelNetQuantity extends LabelQuantity {
  /** Items in a multipack ("6 x 1,5 L" → 6); 1 for a single item. `amount` is per item. */
  count: number;
}

export interface LabelReading {
  kcalPer100: number | null;
  kcalBasis: LabelBasis | null;
  /** The kJ figure of the per-100 column when the label prints one (the R8 cross-check). */
  kjPer100: number | null;
  kcalPerServing: number | null;
  servingSize: LabelQuantity | null;
  kcalPerPack: number | null;
  net: LabelNetQuantity | null;
  /** A drained weight next to a drained word ("peso escorrido 240 g"); feeds rule R4. */
  drained: LabelQuantity | null;
  warnings: LabelWarning[];
}

// ---------------------------------------------------------------------------------------------
// Normalisation

/**
 * Compatibility-folds, strips diacritics and lower-cases: full-width digits become ASCII, "㎏"
 * becomes "kg", "ℓ" becomes "l", "Énergie" becomes "energie". Every keyword list below goes
 * through the same fold, so matching is consistent across scripts (Japanese voiced kana fold
 * to their unvoiced form on both sides).
 */
export function foldText(s: string): string {
  return s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Fixes the commonest OCR confusions inside numbers before folding (O→0, I/l→1, I→l unit). */
function fixOcrDigits(raw: string): string {
  return (
    raw
      // "1O0", "36O kcal", "1,O" → zeros when glued to a digit
      .replace(/(?<=\d[.,]?)[oO](?=[\d.,\s%)]|$)/gm, '0')
      .replace(/(?<![\p{L}\d])[oO](?=[.,]?\d)/gu, '0')
      // "1l0" / "1I0" / "1|0" between digits → 1
      .replace(/(?<=\d)[lI|](?=\d)/g, '1')
      // "1,5 I" (capital I read for l) → litre
      .replace(/(?<=\d\s?)I(?![\p{L}])/gu, 'l')
      // "9B kcal": B read for 8 between a digit and a digit or a unit
      .replace(/(?<=\d)B(?=\d|\s?[kK])/g, '8')
      // "98Kkcal": a doubled k before cal
      .replace(/[kK](?=[kK]ca)/g, '')
      // "412k/98 kcal": the J of kJ lost before the slash of a kJ / kcal pair
      .replace(/(?<=\d\s?)[kK](?=\s?\/\s?\d)/g, 'kJ')
  );
}

// ---------------------------------------------------------------------------------------------
// Numbers

/** A number as printed: "1530", "1,5", "0.75", "1 530" (space or apostrophe thousands). */
const NUM = String.raw`(?:\d{1,2}[ \u00a0\u202f']\d{3}(?!\d)|\d+(?:[.,]\d+)?)`;

/** "1,5" → 1.5, "1.500" → 1500, "1 530" → 1530, "0,750" → 0.75. */
export function parseLabelNumber(s: string): number {
  const compact = s.replace(/[ \u00a0\u202f']/g, '');
  const thousands = /^([1-9]\d{0,2})[.,](\d{3})$/.exec(compact);
  if (thousands) return Number(`${thousands[1]}${thousands[2]}`);
  return Number(compact.replace(',', '.'));
}

function alt(words: readonly string[]): string {
  return [...new Set(words.map(foldText))]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
}

// ---------------------------------------------------------------------------------------------
// Units

/** After a Latin or Cyrillic unit, no further letter of those scripts may follow. */
const END = '(?![a-zа-я])';

const MASS_UNITS: Record<string, number> = {
  kg: 1000,
  кг: 1000,
  千克: 1000,
  公斤: 1000,
  キログラム: 1000,
  kilograms: 1000,
  kilogramas: 1000,
  g: 1,
  gr: 1,
  grams: 1,
  gram: 1,
  gramas: 1,
  gramos: 1,
  grammes: 1,
  gramm: 1,
  grammi: 1,
  gramow: 1,
  г: 1,
  гр: 1,
  克: 1,
  グラム: 1,
  mg: 0.001,
  мг: 0.001,
};
const VOLUME_UNITS: Record<string, number> = {
  ml: 1,
  мл: 1,
  毫升: 1,
  ミリリットル: 1,
  cl: 10,
  dl: 100,
  l: 1000,
  lt: 1000,
  ltr: 1000,
  litre: 1000,
  litres: 1000,
  liter: 1000,
  liters: 1000,
  litros: 1000,
  litro: 1000,
  litri: 1000,
  л: 1000,
  литр: 1000,
  литра: 1000,
  升: 1000,
  リットル: 1000,
};
const US_UNITS: Record<string, { factor: number; unit: LabelBasis }> = {
  'fl oz': { factor: 29.5735, unit: 'ml' },
  'fl. oz': { factor: 29.5735, unit: 'ml' },
  oz: { factor: 28.3495, unit: 'g' },
  lb: { factor: 453.592, unit: 'g' },
  lbs: { factor: 453.592, unit: 'g' },
};

const UNIT_TABLE: Record<string, { factor: number; unit: LabelBasis; us?: boolean }> = {};
for (const [k, f] of Object.entries(MASS_UNITS)) UNIT_TABLE[foldText(k)] = { factor: f, unit: 'g' };
for (const [k, f] of Object.entries(VOLUME_UNITS))
  UNIT_TABLE[foldText(k)] = { factor: f, unit: 'ml' };
for (const [k, v] of Object.entries(US_UNITS)) UNIT_TABLE[foldText(k)] = { ...v, us: true };

const UNIT = `(?:${alt(Object.keys(UNIT_TABLE))})${END}`;
const QTY_RE = () => new RegExp(`(${NUM})\\s*(${UNIT})`, 'gu');

function toQuantity(numText: string, unitText: string): (LabelQuantity & { us: boolean }) | null {
  const u = UNIT_TABLE[unitText.replace(/\s+/g, ' ')];
  if (!u) return null;
  const amount = Math.round(parseLabelNumber(numText) * u.factor * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, unit: u.unit, us: u.us === true };
}

// ---------------------------------------------------------------------------------------------
// Keywords (written naturally; folded at load time)

const ENERGY_WORDS = alt([
  'energy',
  'energie',
  'énergie',
  'energía',
  'energia',
  'energetyczna',
  'brennwert',
  'valor energético',
  'valore energetico',
  'wartość energetyczna',
  'энергетическая',
  'энергетич',
  'калорийность',
  'エネルギー',
  '熱量',
  '热量',
  '能量',
  'calories',
  // Dutch and Greek: the label is in the product's language, not the app's (label-check.md §4.3).
  'energetische waarde',
  'ενέργεια',
]);
const NUTRIENT_WORDS = alt([
  'fat',
  'gordura',
  'lípidos',
  'fett',
  'matières grasses',
  'grasas',
  'grassi',
  'tłuszcz',
  'жиры',
  'жир',
  '脂質',
  '脂肪',
  'protein',
  'proteína',
  'eiweiß',
  'protéines',
  'proteine',
  'białko',
  'белки',
  'たんぱく質',
  '蛋白质',
  'carbohydrate',
  'hidratos',
  'kohlenhydrate',
  'glucides',
  'carboidrati',
  'węglowodany',
  'углеводы',
  '炭水化物',
  '碳水化合物',
  'eiwitten',
  'koolhydraten',
  'λιπαρά',
  'πρωτεΐνες',
  'υδατάνθρακες',
]);
const REFERENCE_WORDS = alt([
  'reference intake',
  'referência',
  'referenzmenge',
  'référence',
  'referencia',
  'riferimento',
  'referencyjn',
  'суточн',
  'nrv',
  '营养素参考值',
  '8400 kj',
  '8 400 kj',
  '2000 kcal',
  '2 000 kcal',
  'calories a day',
  'calorie diet',
]);
const NET_WORDS = alt([
  'net weight',
  'net wt',
  'net contents',
  'net content',
  'net',
  'peso líquido',
  'peso liquido',
  'conteúdo líquido',
  'peso neto',
  'contenido neto',
  'poids net',
  'contenance',
  'nettofüllmenge',
  'nettogewicht',
  'füllmenge',
  'inhalt',
  'peso netto',
  'contenuto netto',
  'masa netto',
  'waga netto',
  'netto',
  'nettoinhalt',
  'zawartość',
  'масса нетто',
  'нетто',
  'объем',
  'объём',
  '内容量',
  '净含量',
  '净重',
  '淨含量',
  'netto-inhoud',
  'nettogewicht',
  'καθαρό βάρος',
  'καθαρή ποσότητα',
]);
const DRAINED_WORDS = alt([
  'drained',
  'escorrido',
  'escurrido',
  'égoutté',
  'abtropfgewicht',
  'sgocciolato',
  'po odsączeniu',
  'сухих веществ',
  '固形量',
  '固形物',
  'uitlekgewicht',
  'στραγγισμένο',
]);
const SERVING_WORDS = alt([
  'per serving',
  'serving',
  'per portion',
  'portion',
  'por porção',
  'porção',
  'porcao',
  'por ración',
  'ración',
  'porción',
  'pro portion',
  'par portion',
  'per porzione',
  'porzione',
  'porcja',
  'porcji',
  'на порцию',
  'порци',
  '1食',
  '一食',
  '每份',
  '1回',
  'per bar',
  'per piece',
  'per biscuit',
  'pro stück',
  'por unidade',
  'par pièce',
  'per pezzo',
  'na sztukę',
  'на штуку',
  'per portie',
  'ανά μερίδα',
]);
const PACK_WORDS = alt([
  'per pack',
  'per package',
  'per container',
  'per can',
  'per bottle',
  'por embalagem',
  'por envase',
  'pro packung',
  'par paquet',
  'per confezione',
  'na opakowanie',
  'на упаковку',
  '1本',
  '1袋',
  '1缶',
  '1パック',
  '1個',
  '每包',
  '每瓶',
  '每罐',
  '每袋',
]);

const KJ_UNIT = `(?:kj${END}|k\\s?j${END}|кдж|кдж${END}|千焦|干焦|kilojoules?)`; // 干焦: OCR misread of 千焦
const KCAL_UNIT = `(?:k\\s?ca[l1i|]${END}|kcal|ккал|千卡|干卡|大卡|${foldText('キロカロリー')}|kilocalories?)`;

// ---------------------------------------------------------------------------------------------
// Energy

interface Span {
  start: number;
  end: number;
}

interface Marker extends Span {
  kind: LabelColumn;
  basis?: LabelBasis;
  size?: LabelQuantity;
}

interface EnergyCell {
  kj: number | null;
  kcal: number | null;
}

type EnergyToken = { kind: 'kj' | 'kcal'; value: number; at: number };

/**
 * The energy units and the bare numbers of a line in reading order: `u` a kJ or kcal unit, `n` a
 * number that is neither a percentage nor a quantity ("100 g").
 */
function energySequence(line: string): Array<{ u?: 'kj' | 'kcal'; n?: number; at: number }> {
  const seq: Array<{ u?: 'kj' | 'kcal'; n?: number; at: number; end: number }> = [];
  for (const m of line.matchAll(new RegExp(`(?<![a-zа-я])(?:(${KJ_UNIT})|(${KCAL_UNIT}))`, 'gu'))) {
    seq.push({ u: m[1] ? 'kj' : 'kcal', at: m.index, end: m.index + m[0].length });
  }
  if (seq.length === 0) return [];
  const taken = [...line.matchAll(QTY_RE())].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  const units = seq.slice();
  for (const m of line.matchAll(new RegExp(`${NUM}(?!\\s*%)`, 'gu'))) {
    const at = m.index;
    const end = at + m[0].length;
    if (/[\d.,]/.test(line[end] ?? '')) continue; // the first digits of "18 %" or of a longer number
    // "100 g" is a quantity, but "380 kJ" is not (k and J are no quantity units, "1 kcal" neither).
    if (taken.some((q) => q.at <= at && at < q.end) && !units.some((u) => u.at >= end && u.at <= end + 2)) continue;
    seq.push({ n: parseLabelNumber(m[0]), at, end });
  }
  return seq.sort((a, b) => a.at - b.at);
}

function lineEnergyTokens(line: string): EnergyToken[] {
  const out: EnergyToken[] = [];
  // "Energia kJ 1552 / kcal 366", "Energy (kcal) 90": the unit printed before its number. Read the
  // usual way, the kJ figure would be taken for kcal ("1552 / kcal", "247 kcal 59").
  const seq = energySequence(line);
  const unitFirst = seq[0]?.u !== undefined;
  if (unitFirst && seq[seq.length - 1]?.n !== undefined && seq.every((t, i) => t.n !== undefined || seq[i + 1]?.n !== undefined)) {
    let unit: 'kj' | 'kcal' = 'kj';
    for (const t of seq) {
      if (t.u !== undefined) unit = t.u;
      else out.push({ kind: unit, value: t.n as number, at: t.at });
    }
    return out;
  }
  // "kJ 380 kcal": a unit, a number, a unit and nothing after. Either order fits; no value is read.
  if (unitFirst && seq.length === 3 && seq[1]?.n !== undefined && seq[2]?.u !== undefined) return out;
  const re = new RegExp(`(${NUM})\\s*(?:\\(\\s*)?(?:(${KJ_UNIT})|(${KCAL_UNIT}))`, 'gu');
  for (const m of line.matchAll(re)) {
    out.push({ kind: m[2] ? 'kj' : 'kcal', value: parseLabelNumber(m[1] as string), at: m.index });
  }
  if (out.length > 0) return out;
  // "kJ/kcal 1530/366 459/110": a combined header with slash pairs.
  if (new RegExp(`${KJ_UNIT}\\s*/\\s*${KCAL_UNIT}`, 'u').test(line)) {
    for (const m of line.matchAll(new RegExp(`(${NUM})\\s*/\\s*(${NUM})`, 'gu'))) {
      out.push({ kind: 'kj', value: parseLabelNumber(m[1] as string), at: m.index });
      out.push({ kind: 'kcal', value: parseLabelNumber(m[2] as string), at: m.index + 1 });
    }
    return out;
  }
  // US "Calories 230" (unit before the number).
  const us = /\bcalories\s*(\d{1,4})\b/.exec(line);
  if (us) out.push({ kind: 'kcal', value: Number(us[1]), at: us.index });
  return out;
}

function energyBlock(lines: string[]): { lines: string[]; firstLine: number } | null {
  const energyRe = new RegExp(ENERGY_WORDS, 'u');
  const nutrientRe = new RegExp(NUTRIENT_WORDS, 'u');
  const refRe = new RegExp(REFERENCE_WORDS, 'u');
  const hasTokens = (l: string) => !refRe.test(l) && lineEnergyTokens(l).length > 0;

  let first = lines.findIndex((l) => energyRe.test(l) && !refRe.test(l));
  if (first >= 0 && !hasTokens(lines[first] as string)) {
    // The keyword may sit on its own line with the numbers on the next one.
    const next = lines[first + 1];
    if (next === undefined || !hasTokens(next)) {
      const any = lines.findIndex((l, i) => i > first && hasTokens(l));
      if (any < 0) return null;
      first = any;
    }
  }
  if (first < 0) {
    first = lines.findIndex(hasTokens);
    if (first < 0) return null;
  }
  const blank = (l: string) => l.trim() === '';
  // OCR sometimes puts the kJ half of the row on the line above the keyword.
  let prev = first - 1;
  while (prev >= 0 && blank(lines[prev] as string)) prev--;
  const above = lines[prev];
  if (above !== undefined && hasTokens(above) && !nutrientRe.test(above) && !energyRe.test(above))
    first = prev;

  const block: string[] = [];
  for (let i = first; i < lines.length && block.length < 3; i++) {
    const l = lines[i] as string;
    if (blank(l)) continue;
    if (i > first && block.length > 0 && (nutrientRe.test(l) || !hasTokens(l))) break;
    if (!refRe.test(l)) block.push(l);
  }
  return { lines: block, firstLine: first };
}

/** Pairs kJ and kcal values into columns in reading order. */
function energyCells(block: string[]): EnergyCell[] {
  const kj: number[] = [];
  const kcal: number[] = [];
  for (const l of block) {
    for (const t of lineEnergyTokens(l)) (t.kind === 'kj' ? kj : kcal).push(t.value);
  }
  const n = Math.max(kj.length, kcal.length);
  const cells: EnergyCell[] = [];
  for (let i = 0; i < n; i++) cells.push({ kj: kj[i] ?? null, kcal: kcal[i] ?? null });
  return cells;
}

function cellKcal(cell: EnergyCell, max: number, warnings: Set<LabelWarning>): number | null {
  const fromKj =
    cell.kj !== null && cell.kj >= 0 && cell.kj / KJ_PER_KCAL <= max ? cell.kj / KJ_PER_KCAL : null;
  const direct = cell.kcal !== null && cell.kcal >= 0 && cell.kcal <= max ? cell.kcal : null;
  if ((cell.kj !== null && fromKj === null) || (cell.kcal !== null && direct === null)) {
    warnings.add('implausibleEnergy');
  }
  if (direct !== null && fromKj !== null) {
    if (Math.abs(direct - fromKj) > Math.max(2, fromKj * 0.025)) warnings.add('energyMismatch');
    return Math.round(direct);
  }
  if (direct !== null) return Math.round(direct);
  if (fromKj !== null) return Math.round(fromKj);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Column headers

function findMarkers(text: string, exclude: Span | null): Marker[] {
  const markers: Marker[] = [];
  const overlaps = (s: Span) => exclude !== null && s.start < exclude.end && s.end > exclude.start;

  const per100 = new RegExp(`(?<![\\d.,])100\\s*(${UNIT})`, 'gu');
  for (const m of text.matchAll(per100)) {
    const q = toQuantity('100', m[1] as string);
    const span = { start: m.index, end: m.index + m[0].length };
    if (q && !q.us && q.amount === 100 && !overlaps(span))
      markers.push({ kind: 'per100', basis: q.unit, ...span });
  }
  for (const [kind, words] of [
    ['serving', SERVING_WORDS],
    ['pack', PACK_WORDS],
  ] as const) {
    for (const m of text.matchAll(new RegExp(words, 'gu'))) {
      const span = { start: m.index, end: m.index + m[0].length };
      // "1食(30g)当たり", "per serving (30 g)", "1 portion = 30 g": a size close after the word.
      const after = text.slice(span.end, span.end + 16);
      const q = new RegExp(`^[\\s(=:（]*(${NUM})\\s*(${UNIT})`, 'u').exec(after);
      // "Per 30g serving": or just before it.
      const b = q
        ? null
        : new RegExp(`(${NUM})\\s*(${UNIT})[\\s)]*$`, 'u').exec(
            text.slice(Math.max(0, span.start - 14), span.start),
          );
      const hit = q ?? b;
      const size = hit ? toQuantity(hit[1] as string, hit[2] as string) : null;
      const marker: Marker = { kind, ...span };
      if (size) marker.size = { amount: size.amount, unit: size.unit };
      markers.push(marker);
    }
  }
  markers.sort((a, b) => a.start - b.start);
  // "per serving (100 g)": a "100 g" that is a serving's own size is not a per-100 column.
  return markers.filter(
    (m) =>
      m.kind !== 'per100' ||
      !markers.some((o) => o.size?.amount === 100 && o.end <= m.start && m.start <= o.end + 16),
  );
}

/** Column kinds in order, one per kind, from the headers that precede the energy row. */
function columnOrder(markers: Marker[], energyStart: number): Marker[] {
  const before = markers.filter((m) => m.start < energyStart);
  const source = before.length > 0 ? before : markers;
  const seen = new Set<LabelColumn>();
  const cols: Marker[] = [];
  for (const m of source) {
    if (seen.has(m.kind)) continue;
    seen.add(m.kind);
    cols.push(m);
  }
  return cols;
}

// ---------------------------------------------------------------------------------------------
// Net quantity

interface NetFound {
  net: LabelNetQuantity;
  span: Span;
  converted: boolean;
}

function multipackAt(text: string, from: number, to: number): NetFound | null {
  const slice = text.slice(from, to);
  const x = '[x×✕*х]';
  const countFirst = new RegExp(`(?<![\\d.,])(\\d{1,3})\\s*${x}\\s*(${NUM})\\s*(${UNIT})`, 'u');
  const sizeFirst = new RegExp(`(${NUM})\\s*(${UNIT})\\s*${x}\\s*(\\d{1,3})(?![\\d.,])`, 'u');
  let m = countFirst.exec(slice);
  if (m) {
    const q = toQuantity(m[2] as string, m[3] as string);
    if (q) return pack(Number(m[1]), q, from + m.index, m[0].length);
  }
  m = sizeFirst.exec(slice);
  if (m) {
    const q = toQuantity(m[1] as string, m[2] as string);
    if (q) return pack(Number(m[3]), q, from + m.index, m[0].length);
  }
  return null;
}

function pack(
  count: number,
  q: LabelQuantity & { us: boolean },
  start: number,
  len: number,
): NetFound | null {
  if (count < 1) return null;
  return {
    net: { count, amount: roundAmount(q.amount, q.us), unit: q.unit },
    span: { start, end: start + len },
    converted: q.us,
  };
}

function roundAmount(amount: number, us: boolean): number {
  return us ? Math.round(amount) : Math.round(amount * 100) / 100;
}

/** The first quantity in a slice, preferring a metric one in parentheses after a US one. */
function quantityAt(text: string, from: number, to: number): NetFound | null {
  const slice = text.slice(from, to);
  const multi = multipackAt(text, from, to);
  const matches = [...slice.matchAll(QTY_RE())];
  const first = matches[0];
  if (!first) return multi;
  if (multi && multi.span.start <= from + first.index) return multi;
  const q = toQuantity(first[1] as string, first[2] as string);
  if (!q) return multi;
  if (q.us) {
    const metric = matches.slice(1).find((m) => {
      const mq = toQuantity(m[1] as string, m[2] as string);
      return mq !== null && !mq.us;
    });
    if (metric) {
      const mq = toQuantity(metric[1] as string, metric[2] as string) as LabelQuantity;
      return found(1, mq, false, from + metric.index, metric[0].length);
    }
  }
  return found(1, q, q.us, from + first.index, first[0].length);
}

function found(
  count: number,
  q: LabelQuantity,
  converted: boolean,
  start: number,
  len: number,
): NetFound {
  return {
    net: { count, amount: roundAmount(q.amount, converted), unit: q.unit },
    span: { start, end: start + len },
    converted,
  };
}

function findNet(text: string): (NetFound & { guessed: boolean }) | null {
  const drainedRe = new RegExp(DRAINED_WORDS, 'u');
  // 1. After a net keyword ("Net weight: 400 g", "内容量 400g", "Масса нетто 400 г").
  for (const m of text.matchAll(new RegExp(`(?<![a-zа-я])(?:${NET_WORDS})(?![a-zа-я])`, 'gu'))) {
    const end = m.index + m[0].length;
    if (drainedRe.test(text.slice(end, end + 14))) continue; // "poids net égoutté"
    const hit = quantityAt(text, end, Math.min(text.length, end + 40));
    if (hit) return { ...hit, guessed: false };
  }
  // 2. Next to the ℮ estimated-sign (OCR reads it as "e"): "400 g ℮", "℮ 1,5 L".
  const e = new RegExp(
    `(${NUM})\\s*(${UNIT})\\s*[e℮](?![\\p{L}])|[℮]\\s*(${NUM})\\s*(${UNIT})`,
    'u',
  ).exec(text);
  if (e) {
    const q = e[1] ? toQuantity(e[1], e[2] as string) : toQuantity(e[3] as string, e[4] as string);
    if (q) return { ...found(1, q, q.us, e.index, e[0].length), guessed: false };
  }
  // 3. A multipack form anywhere.
  const multi = multipackAt(text, 0, text.length);
  if (multi) return { ...multi, guessed: false };
  // 4. Fallback: the largest quantity that is not "100 g", a serving size or a nutrient amount.
  const nutrientRe = new RegExp(`(?:${NUTRIENT_WORDS}|${SERVING_WORDS})`, 'u');
  let best: NetFound | null = null;
  for (const line of linesWithOffsets(text)) {
    if (nutrientRe.test(line.text)) continue;
    for (const m of line.text.matchAll(QTY_RE())) {
      const q = toQuantity(m[1] as string, m[2] as string);
      if (!q || q.amount === 100) continue;
      const before = line.text.slice(Math.max(0, m.index - 6), m.index);
      if (/\(|per|pro|por|pour|на|每/.test(before)) continue;
      if (!best || q.amount > best.net.amount)
        best = found(1, q, q.us, line.offset + m.index, m[0].length);
    }
  }
  return best ? { ...best, guessed: true } : null;
}

/** "Peso escorrido: 240 g", "poids net égoutté 240 g", "固形量 70g": the quantity after a drained word. */
function findDrained(text: string): LabelQuantity | null {
  for (const m of text.matchAll(new RegExp(DRAINED_WORDS, 'gu'))) {
    const end = m.index + m[0].length;
    const hit = quantityAt(text, end, Math.min(text.length, end + 24));
    if (hit && hit.net.count === 1) return { amount: hit.net.amount, unit: hit.net.unit };
  }
  return null;
}

function linesWithOffsets(text: string): Array<{ text: string; offset: number }> {
  const out: Array<{ text: string; offset: number }> = [];
  let offset = 0;
  for (const t of text.split('\n')) {
    out.push({ text: t, offset });
    offset += t.length + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Entry point

/**
 * Extracts energy per 100 g/ml, per serving and per pack, and the net quantity, from OCR text
 * of a food label in any of the app's languages. Every field is `null` when not found; the
 * caller shows the result for confirmation and never saves it unseen.
 */
export function parseLabelText(raw: string): LabelReading {
  const text = foldText(fixOcrDigits(raw)).replace(/\r\n?/g, '\n');
  const warnings = new Set<LabelWarning>();
  const reading: LabelReading = {
    kcalPer100: null,
    kcalBasis: null,
    kjPer100: null,
    kcalPerServing: null,
    servingSize: null,
    kcalPerPack: null,
    net: null,
    drained: findDrained(text),
    warnings: [],
  };

  const net = findNet(text);
  if (net) {
    reading.net = net.net;
    if (net.guessed) warnings.add('netQuantityGuessed');
    if (net.converted) warnings.add('netQuantityConverted');
  }

  const lines = text.split('\n');
  const block = energyBlock(lines);
  if (block) {
    const energyStart = lines.slice(0, block.firstLine).reduce((n, l) => n + l.length + 1, 0);
    const cells = energyCells(block.lines);
    const markers = findMarkers(text, net && !net.guessed ? net.span : null);
    let cols = columnOrder(markers, energyStart);
    if (cols.length === 0 || (cols[0]?.kind !== 'per100' && cells.length > cols.length)) {
      // No header, or more values than headers: assume the usual per-100 first column.
      warnings.add('per100Assumed');
      cols = [{ kind: 'per100', start: 0, end: 0 }, ...cols];
    }
    cells.forEach((cell, i) => {
      const col = cols[i];
      if (!col) return;
      if (col.kind === 'per100' && reading.kcalPer100 === null) {
        reading.kcalPer100 = cellKcal(cell, MAX_KCAL_PER_100, warnings);
        if (cell.kj !== null && cell.kj > 0 && cell.kj <= MAX_KCAL_PER_100 * KJ_PER_KCAL)
          reading.kjPer100 = Math.round(cell.kj);
        reading.kcalBasis = col.basis ?? reading.net?.unit ?? 'g';
      } else if (col.kind === 'serving' && reading.kcalPerServing === null) {
        reading.kcalPerServing = cellKcal(cell, MAX_KCAL_ANY, warnings);
        reading.servingSize = col.size ?? null;
      } else if (col.kind === 'pack' && reading.kcalPerPack === null) {
        reading.kcalPerPack = cellKcal(cell, MAX_KCAL_ANY, warnings);
      }
    });
  }

  reading.warnings = [...warnings];
  return reading;
}

/**
 * Energy for one item of the pack, when it can be derived: the per-pack value, else per 100
 * scaled by the item size (bases must match). Mirrors `unitKcal` in product.ts.
 */
export function labelKcalPerItem(r: LabelReading): number | null {
  if (r.kcalPerPack !== null)
    return r.net && r.net.count > 1 ? Math.round(r.kcalPerPack / r.net.count) : r.kcalPerPack;
  if (r.kcalPer100 !== null && r.net && r.kcalBasis === r.net.unit) {
    return Math.round((r.kcalPer100 * r.net.amount) / 100);
  }
  return null;
}
