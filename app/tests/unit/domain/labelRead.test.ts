// SPDX-License-Identifier: GPL-3.0-only
// "Read from label": from recognised lines to the result screen's rows (docs/design/label-check.md
// §4.3–§4.5), and the confirmed values into the check card's working copy, where rules R1–R13 run.
import { describe, expect, it } from 'vitest';
import { draftFlags, emptyDraft } from '../../../src/domain/labelCheck';
import {
  applyRead,
  defaultChoice,
  numbersIn,
  readFoundAnything,
  readLabel,
  readMarks,
  type OcrLine,
  type OcrPage,
} from '../../../src/domain/labelRead';

/** A page from text lines: one word per space-separated token, boxes on a 20 px grid. */
function page(lines: string[], confidence = 0.95, low: Record<string, number> = {}): OcrPage {
  const out: OcrLine[] = lines.map((text, row) => {
    let x = 0;
    const words = text
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => {
        const word = { text: w, confidence: low[w] ?? confidence, box: { x, y: row * 20, w: w.length * 8, h: 16 } };
        x += w.length * 8 + 8;
        return word;
      });
    return { text, confidence, box: { x: 0, y: row * 20, w: x, h: 16 }, words };
  });
  return { width: 400, height: lines.length * 20, lines: out };
}

const BEANS = page([
  'Informação nutricional por 100 g',
  'Energia 412 kJ / 98 kcal',
  'Lípidos 0,5 g',
  'Hidratos de carbono 13 g',
  'Peso líquido 400 g ℮',
]);

describe('numbersIn', () => {
  it.each([
    ['98kcal', [98]],
    ['412kJ/98kcal', [412, 98]],
    ['1,5', [1.5]],
    ['４００ｇ', [400]],
    ['1O0', [100]],
    ['Energia', []],
  ])('%s', (word, numbers) => expect(numbersIn(word)).toEqual(numbers));
});

describe('readLabel', () => {
  it('a clean pt-PT table: energy and size read clearly, each located on the photo', () => {
    const r = readLabel(BEANS);
    expect(r.energy).toMatchObject({ kind: 'per100', kcal: 98, basis: 'g', kj: 412, clear: true, reason: null });
    expect(r.energy?.mark).toEqual({ x: 136, y: 20, w: 16, h: 16 });
    expect(r.size).toMatchObject({ amount: 400, unit: 'g', count: 1, drained: null, clear: true, reason: null });
    expect(r.size?.mark?.y).toBe(80);
    expect(readMarks(r, 'food').map((m) => `${m.letter}:${m.field}`)).toEqual(['A:energy', 'B:size']);
    expect(readMarks(r, 'water').map((m) => `${m.letter}:${m.field}`)).toEqual(['A:size']);
  });

  it('faint print: a number below the confidence threshold needs a check', () => {
    const r = readLabel(page(['per 100 g', 'Energy 1046 kJ / 250 kcal', 'Net weight 500 g'], 0.95, { '500': 0.6 }));
    expect(r.energy?.clear).toBe(true);
    expect(r.size).toMatchObject({ clear: false, reason: 'faint' });
  });

  it('kJ and kcal that do not agree', () => {
    const r = readLabel(page(['por 100 g', 'Energia 1612 kJ / 365 kcal']));
    expect(r.energy).toMatchObject({ kcal: 365, clear: false, reason: 'kjMismatch' });
  });

  it('no per-100 column: a portion column gives per 100 from its own size', () => {
    const r = readLabel(page(['Per serving (30 g)', 'Energy 502 kJ / 120 kcal', 'Net weight 375 g']));
    expect(r.energy).toMatchObject({ kind: 'per100', kcal: 400, basis: 'g', clear: false, reason: 'noPer100' });
  });

  it('only a per-pack column: offered as the energy of one item', () => {
    const r = readLabel(page(['Per can', 'Energy 594 kJ / 139 kcal']));
    expect(r.energy).toMatchObject({ kind: 'pack', kcal: 139, reason: 'noPer100' });
  });

  it('two weights on a tin', () => {
    const r = readLabel(page(['per 100 g', 'Energia 824 kJ / 197 kcal', 'Peso líquido 120 g', 'Peso escorrido 78 g']));
    expect(r.size).toMatchObject({ amount: 120, drained: 78, clear: false, reason: 'twoWeights' });
  });

  it('a guessed size is never "read clearly"', () => {
    const r = readLabel(page(['Rice', 'per 100 g', 'Energy 1500 kJ / 354 kcal', '1 kg']));
    expect(r.size).toMatchObject({ amount: 1000, reason: 'guessed', clear: false });
    expect(r.size?.mark?.y).toBe(60);
  });

  it('a multipack keeps its count', () => {
    const r = readLabel(page(['Água mineral natural', '6 x 1,5 L']));
    expect(r.size).toMatchObject({ amount: 1500, unit: 'ml', count: 6 });
    expect(r.size?.mark?.x).toBe(32);
  });

  it('nothing readable: could not read', () => {
    const r = readLabel(page(['Best before see lid']));
    expect(r.energy).toBeNull();
    expect(r.size).toBeNull();
    expect(readFoundAnything(r, 'food')).toBe(false);
  });

  it('energy alone counts as something for food, not for water', () => {
    const r = readLabel(page(['per 100 ml', 'Energy 180 kJ / 43 kcal']));
    expect(readFoundAnything(r, 'food')).toBe(true);
    expect(readFoundAnything(r, 'water')).toBe(false);
  });
});

describe('applyRead', () => {
  it('copies confirmed values with the label source and feeds the rules', () => {
    const r = readLabel(BEANS);
    const next = applyRead(emptyDraft(), defaultChoice(r, 'food'), 'food');
    expect(next).toMatchObject({ massG: 400, kcalPer100: 98, kcalBasis: 'g', sizeSource: 'label', energySource: 'label' });
    expect(next.context.kjPer100).toBe(412);
    expect(draftFlags(next, 'food')).toEqual([]);
  });

  it('a corrected row keeps the user as its source', () => {
    const r = readLabel(BEANS);
    const choice = defaultChoice(r, 'food');
    const next = applyRead(emptyDraft(), { ...choice, energy: { ...choice.energy!, kcal: 95, source: 'user' } }, 'food');
    expect(next).toMatchObject({ kcalPer100: 95, energySource: 'user', sizeSource: 'label' });
  });

  it('a multipack: single items by default, the count pre-selected on the quantity step', () => {
    const r = readLabel(page(['6 x 1,5 L']));
    const next = applyRead(emptyDraft(), defaultChoice(r, 'water'), 'water');
    expect(next).toMatchObject({ volumeMl: 1500, massG: null, packCount: 6 });
  });

  it('the whole pack when chosen', () => {
    const r = readLabel(page(['6 x 1,5 L']));
    const choice = defaultChoice(r, 'water');
    const next = applyRead(emptyDraft(), { ...choice, size: { ...choice.size!, amount: 9000 }, packCount: null }, 'water');
    expect(next).toMatchObject({ volumeMl: 9000, packCount: null });
  });

  it('a drained weight raises R4 on the card (no default)', () => {
    const r = readLabel(page(['per 100 g', 'Energia 824 kJ / 197 kcal', 'Peso líquido 120 g', 'Peso escorrido 78 g']));
    const next = applyRead(emptyDraft(), defaultChoice(r, 'food'), 'food');
    const flags = draftFlags(next, 'food');
    expect(flags.map((f) => f.id)).toContain('twoWeights');
  });

  it('kJ read as kcal is caught by R8 through the kJ figure', () => {
    const r = readLabel(page(['per 100 g', 'Energy 412 kJ / 412 kcal', 'Net weight 400 g']));
    const next = applyRead(emptyDraft(), defaultChoice(r, 'food'), 'food');
    expect(draftFlags(next, 'food').map((f) => f.id)).toContain('maybeKj');
  });

  it('energy is not applied for water', () => {
    const r = readLabel(page(['per 100 ml', 'Energy 0 kJ / 0 kcal', '1,5 L ℮']));
    const next = applyRead(emptyDraft(), defaultChoice(r, 'water'), 'water');
    expect(next).toMatchObject({ volumeMl: 1500, kcalPer100: null, energySource: null });
  });

  it('per-pack energy goes to kcalPerUnit', () => {
    const r = readLabel(page(['Per can', 'Energy 594 kJ / 139 kcal', '330 ml ℮']));
    const next = applyRead(emptyDraft(), defaultChoice(r, 'food'), 'food');
    expect(next).toMatchObject({ kcalPerUnit: 139, kcalPer100: null, volumeMl: 330 });
  });
});
