// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — from a page of recognised text to the values the "Read from label" result screen
// offers (docs/design/label-check.md §4.3, §4.4; ADR-0009). Pure: the OCR engine's lines and words
// in, the energy and size rows out, each with a confidence state, a reason and the place on the
// photo where the number was read. `applyRead` copies the confirmed values into the check card's
// working copy with the source `label`, so the plausibility rules R1–R13 run on them as on any
// other values. Nothing is saved here and nothing is ever applied unseen.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { sizeOf, withValues, type CheckRole } from './labelCheck';
import {
  foldText,
  KJ_PER_KCAL,
  parseLabelNumber,
  parseLabelText,
  type LabelReading,
} from './labelText';
import type { LabelDraft, NumberSource } from './types';

/** A rectangle in the pixels of the photo shown on the result screen. */
export interface OcrBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OcrWord {
  text: string;
  /** 0 to 1. */
  confidence: number;
  box: OcrBox;
}

export interface OcrLine {
  text: string;
  /** 0 to 1. */
  confidence: number;
  box: OcrBox;
  words: OcrWord[];
}

/** What an engine (tesseract.js or Apple Vision) recognised in one photo, in reading order. */
export interface OcrPage {
  width: number;
  height: number;
  lines: OcrLine[];
}

/** Why a value needs a check (§4.4). No percentage is ever shown. */
export type ReadReason = 'faint' | 'kjMismatch' | 'twoWeights' | 'noPer100' | 'guessed';

/** §4.4: "Read clearly" needs at least this engine confidence for the number's characters. */
export const CLEAR_CONFIDENCE = 0.85;

export interface EnergyRead {
  /** `per100`: kcal per 100 g or ml; `pack`: kcal for one item. */
  kind: 'per100' | 'pack';
  kcal: number;
  basis: 'g' | 'ml' | null;
  /** The kJ figure of the same column, when printed; the R8 cross-check reads it. */
  kj: number | null;
  clear: boolean;
  reason: ReadReason | null;
  /** Where the number is on the photo; `null` when it could not be located. */
  mark: OcrBox | null;
}

export interface SizeRead {
  /** Grams or millilitres of one item. */
  amount: number;
  unit: 'g' | 'ml';
  /** Items in a multipack ("6 x 1,5 L" → 6); 1 for a single item. */
  count: number;
  /** A drained weight printed beside the net one (rule R4 asks which one the table uses). */
  drained: number | null;
  clear: boolean;
  reason: ReadReason | null;
  mark: OcrBox | null;
}

export interface LabelRead {
  energy: EnergyRead | null;
  size: SizeRead | null;
  /** The recognised text, lines in reading order (kept in memory only, for the rules). */
  text: string;
}

/** The page's text as the extractor reads it: one line per recognised line. */
export function pageText(page: OcrPage): string {
  return page.lines.map((l) => l.text).join('\n');
}

const NUMBER_IN_WORD = /\d+(?:[.,]\d+)?/g;

/** Numbers printed in a word: "98kcal" → [98], "412kJ/98kcal" → [412, 98], "1,5" → [1.5]. */
export function numbersIn(word: string): number[] {
  const text = word.normalize('NFKC').replace(/(?<=\d)[oO](?=\d|$)/g, '0');
  return [...text.matchAll(NUMBER_IN_WORD)].map((m) => parseLabelNumber(m[0]));
}

const ENERGY_HINT =
  /kcal|kj|ккал|кдж|千卡|大卡|千焦|キロカロリー|calories|energ|brennwert|энерг|エネルギー|熱量|热量|能量|ενέργεια/;
const NET_HINT =
  /net|liquid|neto|netto|füll|inhalt|contenance|zawart|нетто|объ[её]м|内容量|净含量|净重|淨含量|καθαρ|℮/;

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.001);

/**
 * The first word, in reading order, that prints one of `values`, preferring lines that `prefer`
 * matches (the energy row, the net-weight line). Returns its box and confidence.
 */
function locate(page: OcrPage, values: readonly number[], prefer: RegExp): OcrWord | null {
  const scan = (lines: readonly OcrLine[]) => {
    for (const line of lines) {
      for (const word of line.words) {
        if (numbersIn(word.text).some((n) => values.some((v) => close(n, v)))) return word;
      }
    }
    return null;
  };
  const preferred = page.lines.filter((l) => prefer.test(foldText(l.text)));
  return scan(preferred) ?? scan(page.lines);
}

function pageConfidence(page: OcrPage): number {
  if (page.lines.length === 0) return 0;
  return page.lines.reduce((sum, l) => sum + l.confidence, 0) / page.lines.length;
}

function energyOf(reading: LabelReading, page: OcrPage): EnergyRead | null {
  let kind: EnergyRead['kind'];
  let kcal: number;
  let basis: EnergyRead['basis'] = null;
  let reason: ReadReason | null = null;
  if (reading.kcalPer100 !== null) {
    kind = 'per100';
    kcal = reading.kcalPer100;
    basis = reading.kcalBasis;
    if (reading.warnings.includes('energyMismatch')) reason = 'kjMismatch';
    else if (reading.warnings.includes('per100Assumed')) reason = 'noPer100';
  } else if (
    reading.kcalPerServing !== null &&
    reading.servingSize !== null &&
    reading.servingSize.amount > 0
  ) {
    // Only a portion column: per 100 follows from the portion's own size (§4.3).
    kind = 'per100';
    kcal = Math.round((reading.kcalPerServing * 1000) / reading.servingSize.amount) / 10;
    basis = reading.servingSize.unit;
    reason = 'noPer100';
  } else if (reading.kcalPerPack !== null) {
    kind = 'pack';
    kcal = reading.kcalPerPack;
    reason = 'noPer100';
  } else {
    return null;
  }
  const kj = kind === 'per100' && reading.kcalPer100 !== null ? reading.kjPer100 : null;
  // The number the user sees outlined: the kcal figure, else the kJ it was worked out from.
  const shown =
    kind === 'per100' && reading.kcalPer100 === null ? (reading.kcalPerServing as number) : kcal;
  const word =
    locate(page, [shown], ENERGY_HINT) ??
    (kj !== null ? locate(page, [kj], ENERGY_HINT) : null) ??
    (reading.kjPer100 !== null ? locate(page, [reading.kjPer100], ENERGY_HINT) : null);
  const confidence = word?.confidence ?? pageConfidence(page);
  if (reason === null && confidence < CLEAR_CONFIDENCE) reason = 'faint';
  // §4.4: a passing kJ cross-check where one exists.
  if (
    reason === null &&
    kj !== null &&
    Math.abs(kcal - kj / KJ_PER_KCAL) > Math.max(2, 0.03 * kcal)
  )
    reason = 'kjMismatch';
  return { kind, kcal, basis, kj, clear: reason === null, reason, mark: word?.box ?? null };
}

const UNIT_FACTOR: Record<string, number> = {
  kg: 1000,
  кг: 1000,
  千克: 1000,
  公斤: 1000,
  キログラム: 1000,
  g: 1,
  gr: 1,
  г: 1,
  гр: 1,
  克: 1,
  グラム: 1,
  ml: 1,
  мл: 1,
  毫升: 1,
  ミリリットル: 1,
  cl: 10,
  dl: 100,
  l: 1000,
  lt: 1000,
  л: 1000,
  升: 1000,
  リットル: 1000,
};
const QTY_IN_WORDS =
  /^(\d+(?:[.,]\d+)?)\s*(kg|кг|千克|公斤|キログラム|gr|г|гр|克|グラム|ml|мл|毫升|ミリリットル|cl|dl|lt|л|升|リットル|g|l)(?![a-zа-я])/u;

/** The first word printing `amount` (g or ml) with its unit, in this word or the next one. */
function locateQuantity(page: OcrPage, amount: number, prefer: RegExp): OcrWord | null {
  const scan = (lines: readonly OcrLine[]) => {
    for (const line of lines) {
      for (let i = 0; i < line.words.length; i++) {
        const word = line.words[i] as OcrWord;
        const joined = foldText(`${word.text} ${line.words[i + 1]?.text ?? ''}`.normalize('NFKC'));
        const m = QTY_IN_WORDS.exec(joined.replace(/(?<=\d)\s+(?=[.,]?\d)/g, ''));
        if (!m) continue;
        const factor = UNIT_FACTOR[m[2] as string] ?? 0;
        if (close(parseLabelNumber(m[1] as string) * factor, amount)) return word;
      }
    }
    return null;
  };
  const preferred = page.lines.filter((l) => prefer.test(foldText(l.text)));
  return scan(preferred) ?? scan(page.lines);
}

function sizeOfReading(reading: LabelReading, page: OcrPage): SizeRead | null {
  const net = reading.net;
  if (!net) return null;
  const word = locateQuantity(page, net.amount, NET_HINT);
  const confidence = word?.confidence ?? pageConfidence(page);
  let reason: ReadReason | null = null;
  const drained =
    reading.drained && reading.drained.unit === net.unit && reading.drained.amount < net.amount
      ? reading.drained.amount
      : null;
  if (drained !== null) reason = 'twoWeights';
  else if (reading.warnings.includes('netQuantityGuessed')) reason = 'guessed';
  else if (confidence < CLEAR_CONFIDENCE) reason = 'faint';
  return {
    amount: net.amount,
    unit: net.unit,
    count: net.count,
    drained,
    clear: reason === null,
    reason,
    mark: word?.box ?? null,
  };
}

/** Reads one page: the energy and size rows of the result screen (§4.4). */
export function readLabel(page: OcrPage): LabelRead {
  const text = pageText(page);
  const reading = parseLabelText(text);
  return { energy: energyOf(reading, page), size: sizeOfReading(reading, page), text };
}

/** §4.5: "could not read" when neither energy nor a size was found (for the role's rows). */
export function readFoundAnything(read: LabelRead, role: CheckRole): boolean {
  if (read.size !== null) return true;
  return role === 'food' && read.energy !== null;
}

/** The letters that lead the rows and mark the photo (A, B): energy first, then size. */
export function readMarks(
  read: LabelRead,
  role: CheckRole,
): Array<{ field: 'energy' | 'size'; letter: string; box: OcrBox }> {
  const out: Array<{ field: 'energy' | 'size'; letter: string; box: OcrBox }> = [];
  const letters = ['A', 'B'];
  if (role === 'food' && read.energy?.mark)
    out.push({ field: 'energy', letter: letters[out.length] as string, box: read.energy.mark });
  if (read.size?.mark)
    out.push({ field: 'size', letter: letters[out.length] as string, box: read.size.mark });
  return out;
}

/** The values the user confirmed on the result screen; a field left `null` is not changed. */
export interface ReadChoice {
  energy: {
    kind: 'per100' | 'pack';
    kcal: number;
    basis: 'g' | 'ml' | null;
    kj: number | null;
    source: NumberSource;
  } | null;
  size: { amount: number; unit: 'g' | 'ml'; source: NumberSource; drained: number | null } | null;
  /** A multipack read as "6 x 1,5 L": `single` keeps one item and pre-selects 6 on the quantity step. */
  packCount: number | null;
}

/** The choice the result screen starts from: single items of a multipack (owner decision 8). */
export function defaultChoice(read: LabelRead, role: CheckRole): ReadChoice {
  const e = role === 'food' ? read.energy : null;
  return {
    energy: e ? { kind: e.kind, kcal: e.kcal, basis: e.basis, kj: e.kj, source: 'label' } : null,
    size: read.size
      ? {
          amount: read.size.amount,
          unit: read.size.unit,
          source: 'label',
          drained: read.size.drained,
        }
      : null,
    packCount: read.size && read.size.count > 1 ? read.size.count : null,
  };
}

/**
 * "Use these" (§4.4): the confirmed values go into the working copy with their source (`label`,
 * or `user` for a row the user corrected), the kJ figure and a drained weight into the context the
 * rules read, and a multipack's count into `packCount`. Flags are not skipped: the card runs the
 * rules on the result.
 */
export function applyRead(draft: LabelDraft, choice: ReadChoice, role: CheckRole): LabelDraft {
  let next: LabelDraft = draft;
  if (choice.size) {
    const { amount, unit, source } = choice.size;
    const values =
      role === 'water'
        ? unit === 'ml'
          ? { volumeMl: amount, massG: null }
          : { massG: amount, volumeMl: null }
        : role === 'petFood'
          ? unit === 'g'
            ? { massG: amount, volumeMl: null }
            : { volumeMl: amount, massG: null }
          : unit === 'g'
            ? { massG: amount, volumeMl: null }
            : { volumeMl: amount, massG: null };
    next = withValues(next, values, source);
    next = {
      ...next,
      packCount: choice.packCount,
      context: { ...next.context, drainedMassG: choice.size.drained },
    };
  }
  if (choice.energy && role === 'food') {
    const { kind, kcal, source } = choice.energy;
    const sizeUnit = sizeOf(next, role)?.unit ?? null;
    next =
      kind === 'per100'
        ? withValues(
            next,
            {
              kcalPer100: kcal,
              kcalBasis: choice.energy.basis ?? sizeUnit ?? 'g',
              kcalPerUnit: null,
            },
            source,
          )
        : withValues(
            next,
            { kcalPerUnit: Math.round(kcal), kcalPer100: null, kcalBasis: null },
            source,
          );
    next = {
      ...next,
      context: { ...next.context, kjPer100: kind === 'per100' ? choice.energy.kj : null },
    };
  }
  return next;
}
