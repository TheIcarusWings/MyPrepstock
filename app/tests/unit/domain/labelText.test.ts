// SPDX-License-Identifier: GPL-3.0-only
// Proof-of-concept tests for the label-text extractor (ADR-0009). Samples imitate what OCR
// engines return for real labels: lines in reading order, stray bars, O/0 and l/1 confusions.
import { describe, expect, it } from 'vitest';
import { labelKcalPerItem, parseLabelNumber, parseLabelText } from '../../../src/domain/labelText';

describe('parseLabelNumber', () => {
  it.each([
    ['1,5', 1.5],
    ['0,750', 0.75],
    ['1.500', 1500],
    ['1,530', 1530],
    ['1 530', 1530],
    ['1 530', 1530],
    ['366', 366],
    ['2.5', 2.5],
  ])('%s → %d', (s, n) => expect(parseLabelNumber(s)).toBe(n));
});

describe('energy columns', () => {
  it('en (UK): per 100 g and per serving with a %RI column', () => {
    const r = parseLabelText(
      [
        'NUTRITION',
        'Typical values   Per 100g   Per 30g serving   %RI*',
        'Energy   1530kJ / 366kcal   459kJ / 110kcal   6%',
        'Fat   20g   6.0g   9%',
        'of which saturates 2.1g 0.6g 3%',
        '*Reference intake of an average adult (8400kJ / 2000kcal)',
        'Net weight 400g ℮',
      ].join('\n'),
    );
    expect(r).toMatchObject({
      kcalPer100: 366,
      kcalBasis: 'g',
      kcalPerServing: 110,
      servingSize: { amount: 30, unit: 'g' },
      net: { count: 1, amount: 400, unit: 'g' },
    });
    expect(r.warnings).toEqual([]);
  });

  it('pt-PT: kJ and kcal on separate lines, decimal commas', () => {
    const r = parseLabelText(
      [
        'Declaração nutricional   por 100 g   por porção (125 g)',
        'Energia   1612 kJ   2015 kJ',
        '   385 kcal   481 kcal',
        'Lípidos   1,5 g   1,9 g',
        'Peso líquido: 500 g',
      ].join('\n'),
    );
    expect(r).toMatchObject({
      kcalPer100: 385,
      kcalPerServing: 481,
      servingSize: { amount: 125, unit: 'g' },
      net: { amount: 500, unit: 'g', count: 1 },
    });
  });

  it('de: Brennwert with a combined "kJ/kcal" header and slash pairs', () => {
    const r = parseLabelText(
      ['Nährwerte  pro 100 ml', 'Brennwert kJ/kcal  180/42', 'Fett  0 g', 'Inhalt: 1,5 l'].join(
        '\n',
      ),
    );
    expect(r).toMatchObject({ kcalPer100: 42, kcalBasis: 'ml', net: { amount: 1500, unit: 'ml' } });
  });

  it('fr: space thousands separator, poids net égoutté is not the net weight', () => {
    const r = parseLabelText(
      [
        'Valeurs nutritionnelles moyennes pour 100 g',
        'Énergie 1 530 kJ / 366 kcal',
        'Matières grasses 20 g',
        'Poids net : 400 g - Poids net égoutté : 240 g',
      ].join('\n'),
    );
    expect(r).toMatchObject({ kcalPer100: 366, net: { amount: 400, unit: 'g' } });
  });

  it('fr: "poids net égoutté" first, then the real net weight', () => {
    const r = parseLabelText('Poids net égoutté : 240 g\nPoids net : 400 g');
    expect(r.net).toEqual({ count: 1, amount: 400, unit: 'g' });
  });

  it('es: per 100 g and per ración', () => {
    const r = parseLabelText(
      [
        'Información nutricional  por 100 g  por ración (40 g)',
        'Valor energético  1700 kJ / 405 kcal  680 kJ / 162 kcal',
        'Grasas 12 g 4,8 g',
        'Peso neto 250 g',
      ].join('\n'),
    );
    expect(r).toMatchObject({
      kcalPer100: 405,
      kcalPerServing: 162,
      servingSize: { amount: 40 },
      net: { amount: 250 },
    });
  });

  it('it: valore energetico, peso netto', () => {
    const r = parseLabelText(
      'Valori medi per 100 g\nEnergia 1490 kJ\n352 kcal\nGrassi 1,5 g\nPeso netto 500 g',
    );
    expect(r).toMatchObject({ kcalPer100: 352, net: { amount: 500, unit: 'g' } });
  });

  it('pl: wartość energetyczna, masa netto', () => {
    const r = parseLabelText(
      'Wartość odżywcza w 100 g\nWartość energetyczna 1555 kJ / 371 kcal\nTłuszcz 1,8 g\nMasa netto: 1 kg',
    );
    expect(r).toMatchObject({ kcalPer100: 371, kcalBasis: 'g', net: { amount: 1000, unit: 'g' } });
  });

  it('ru: inline paragraph, кДж/ккал, масса нетто', () => {
    const r = parseLabelText(
      [
        'Пищевая ценность в 100 г продукта: белки 11 г, жиры 1,5 г, углеводы 70 г.',
        'Энергетическая ценность (калорийность) 1450 кДж / 344 ккал.',
        'Масса нетто 800 г',
      ].join('\n'),
    );
    expect(r).toMatchObject({ kcalPer100: 344, kcalBasis: 'g', net: { amount: 800, unit: 'g' } });
  });

  it('ja: per-serving label only (1食(30g)当たり), full-width digits', () => {
    const r = parseLabelText(
      [
        '栄養成分表示 1食(30g)当たり',
        'エネルギー １５２kcal',
        'たんぱく質 2.1g',
        '脂質 8.0g',
        '内容量 ９０g',
      ].join('\n'),
    );
    expect(r).toMatchObject({
      kcalPer100: null,
      kcalPerServing: 152,
      servingSize: { amount: 30, unit: 'g' },
      net: { amount: 90, unit: 'g' },
    });
    expect(r.warnings).toEqual([]);
  });

  it('ja: drink per bottle with 内容量 500ml×24本', () => {
    const r = parseLabelText('栄養成分表示 100ml当たり\nエネルギー 0kcal\n内容量 500ml×24本');
    expect(r).toMatchObject({
      kcalPer100: 0,
      kcalBasis: 'ml',
      net: { count: 24, amount: 500, unit: 'ml' },
    });
  });

  it('zh-Hans: kJ only with NRV%, 净含量 in 克', () => {
    const r = parseLabelText(
      [
        '营养成分表',
        '项目 每100克 营养素参考值%',
        '能量 1530千焦 18%',
        '蛋白质 7.0克 12%',
        '净含量：400克',
      ].join('\n'),
    );
    expect(r).toMatchObject({ kcalPer100: 366, kcalBasis: 'g', net: { amount: 400, unit: 'g' } });
  });
});

describe('OCR noise', () => {
  it('O for 0, l for 1, kcaI, broken table bars', () => {
    const r = parseLabelText(
      [
        '| Typical values | per 1O0g | per serving (3Og) |',
        '| Energy | l530kJ/366kcaI | 459kJ / 11O kcal |',
        'Net wt 4O0g',
      ].join('\n'),
    );
    expect(r).toMatchObject({ kcalPer100: 366, kcalPerServing: 110, net: { amount: 400 } });
  });

  it('capital I read for a litre sign', () => {
    expect(parseLabelText('Inhalt 1,5 I').net).toEqual({ count: 1, amount: 1500, unit: 'ml' });
  });

  it('drops an implausible per-100 value and keeps the consistent one', () => {
    const r = parseLabelText('per 100 g\nEnergy 1530 kJ / 3660 kcal');
    expect(r.kcalPer100).toBe(366);
    expect(r.warnings).toContain('implausibleEnergy');
  });

  it('flags kJ/kcal that disagree, keeping kcal', () => {
    const r = parseLabelText('per 100 g\nEnergy 1530 kJ / 866 kcal');
    expect(r.kcalPer100).toBe(866);
    expect(r.warnings).toContain('energyMismatch');
  });

  it('keyword on its own line, values on the next', () => {
    const r = parseLabelText('Per 100 ml\nEnergy\n45 kcal\nSugars 10 g');
    expect(r).toMatchObject({ kcalPer100: 45, kcalBasis: 'ml' });
  });

  it('ignores the reference-intake footnote', () => {
    const r = parseLabelText('Reference intake of an average adult (8400 kJ/2000 kcal)');
    expect(r.kcalPer100).toBeNull();
  });
});

describe('real tesseract.js output from the ADR-0009 prototype (degraded photos)', () => {
  it('zh: 能重 / 干焦 misreads, garbage lines', () => {
    const text = [
      'pe',
      '营养成分表',
      '项目         每100克       村和家多考便咏',
      '能重         1530干焦     1',
      '蛋白质      7.0克 12%   0',
      '郊入            20.0克       0',
      '净含量 : 400克',
      'yy',
    ].join('\n');
    expect(parseLabelText(text)).toMatchObject({
      kcalPer100: 366,
      kcalBasis: 'g',
      net: { amount: 400, unit: 'g' },
    });
  });

  it('pt: kJ row above the keyword row, a misread kcal is flagged by the kJ cross-check', () => {
    const text = [
      'Declaração nutricional',
      'EEN AD ANATEL inc SODA cad nná senão ne , SORA',
      '1612 kj    2015 4',
      'Energia              365 kcal — 481 kcal     :',
      'Lípidos           LES SERRA nua AACS ROATSOORA',
      'Hidratos de carbono     789      97,598',
      'Peso líquido: 500 g',
    ].join('\n');
    const r = parseLabelText(text);
    // The header row is unreadable, so the second column cannot be assigned and is left empty.
    expect(r).toMatchObject({ kcalPer100: 365, kcalPerServing: null, net: { amount: 500 } });
    expect(r.warnings).toEqual(expect.arrayContaining(['energyMismatch', 'per100Assumed']));
  });

  it('pt: blank lines between the kJ and kcal rows', () => {
    const text =
      'por 109   por porção (1235 gq)\n1612 kj     2015 bj\n\n385 kcal    4813 kcal\n\n159 199\nPeso líquido: 500 g';
    expect(parseLabelText(text)).toMatchObject({ kcalPer100: 385, net: { amount: 500 } });
  });
});

describe('net quantity', () => {
  it.each([
    ['6 x 1,5 L', { count: 6, amount: 1500, unit: 'ml' }],
    ['6x1.5L', { count: 6, amount: 1500, unit: 'ml' }],
    ['1,5 L x 6', { count: 6, amount: 1500, unit: 'ml' }],
    ['Net contents 4 × 125 g', { count: 4, amount: 125, unit: 'g' }],
    ['Масса нетто 6 х 0,5 л', { count: 6, amount: 500, unit: 'ml' }],
    ['净含量：500毫升×12瓶', { count: 12, amount: 500, unit: 'ml' }],
    ['Conteúdo líquido 33 cl', { count: 1, amount: 330, unit: 'ml' }],
    ['400 g ℮', { count: 1, amount: 400, unit: 'g' }],
    ['NET WT 14.5 OZ (411 g)', { count: 1, amount: 411, unit: 'g' }],
    ['0,75 l e', { count: 1, amount: 750, unit: 'ml' }],
  ])('%s', (text, net) => expect(parseLabelText(text).net).toEqual(net));

  it('converts US-only units and says so', () => {
    const r = parseLabelText('NET 16.9 FL OZ');
    expect(r.net).toEqual({ count: 1, amount: 500, unit: 'ml' });
    expect(r.warnings).toContain('netQuantityConverted');
  });

  it('guesses the largest non-nutrient quantity when there is no keyword', () => {
    const r = parseLabelText('Rice\nper 100 g\nEnergy 1500 kJ / 354 kcal\nFat 0,9 g\n1 kg');
    expect(r.net).toEqual({ count: 1, amount: 1000, unit: 'g' });
    expect(r.warnings).toContain('netQuantityGuessed');
  });

  it('a 100 g net weight is not mistaken for a column header', () => {
    const r = parseLabelText(
      'Net weight 100 g\nper 100 g  per bar (25 g)\nEnergy 2240 kJ / 536 kcal 560 kJ / 134 kcal',
    );
    expect(r).toMatchObject({ kcalPer100: 536, kcalPerServing: 134, net: { amount: 100 } });
  });
});

describe('per pack and per item', () => {
  it('per 100 ml and per can', () => {
    const r = parseLabelText(
      'Per 100 ml   Per can\nEnergy 180 kJ / 42 kcal   594 kJ / 139 kcal\n330 ml ℮',
    );
    expect(r).toMatchObject({ kcalPer100: 42, kcalPerPack: 139, net: { amount: 330, unit: 'ml' } });
    expect(labelKcalPerItem(r)).toBe(139);
  });

  it('kcal per item from per 100 and the size, same basis only', () => {
    const r = parseLabelText('per 100 g\nEnergy 1500 kJ / 354 kcal\nNet weight 500 g');
    expect(labelKcalPerItem(r)).toBe(1770);
    const water = parseLabelText('per 100 ml\nEnergy 0 kJ / 0 kcal\n6 x 1,5 L');
    expect(water.net?.count).toBe(6);
  });

  it('no header at all: assumes per 100 and warns', () => {
    const r = parseLabelText('Energy 1530 kJ / 366 kcal\nNet weight 400 g');
    expect(r.kcalPer100).toBe(366);
    expect(r.warnings).toContain('per100Assumed');
  });

  it('empty or unrelated text', () => {
    const r = parseLabelText('Best before see lid\nStore in a cool dry place');
    expect(r).toEqual({
      kcalPer100: null,
      kcalBasis: null,
      kjPer100: null,
      kcalPerServing: null,
      servingSize: null,
      kcalPerPack: null,
      net: null,
      drained: null,
      warnings: [],
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Build of "Read from label": the outputs the result screen needs, and the keywords of every app
// language (plus Dutch and Greek, label-check.md §4.3), each with a kJ/kcal pair.

describe('kJ of the per-100 column and drained weights', () => {
  it('returns the kJ of the per-100 column for the R8 cross-check', () => {
    const r = parseLabelText('per 100 g   per serving (30 g)\nEnergy 1530 kJ / 366 kcal   459 kJ / 110 kcal');
    expect(r).toMatchObject({ kcalPer100: 366, kjPer100: 1530 });
  });

  it('kcal before kJ on the same row', () => {
    const r = parseLabelText('Nutrition per 100 g\nEnergy 98 kcal / 412 kJ\nNet weight 400 g');
    expect(r).toMatchObject({ kcalPer100: 98, kjPer100: 412, net: { amount: 400 } });
    expect(r.warnings).toEqual([]);
  });

  it('kJ only: kcal is derived and kJ kept', () => {
    const r = parseLabelText('per 100 g\nEnergy 1500 kJ');
    expect(r).toMatchObject({ kcalPer100: 359, kjPer100: 1500 });
  });

  it.each([
    ['Peso líquido 120 g\nPeso escorrido 78 g', 78],
    ['Poids net 400 g\nPoids net égoutté 240 g', 240],
    ['Abtropfgewicht: 150 g', 150],
    ['内容量 190g 固形量 140g', 140],
    ['Netto 400 g  Uitlekgewicht 240 g', 240],
  ])('drained weight in %s', (text, drained) => {
    expect(parseLabelText(text).drained).toEqual({ amount: drained, unit: 'g' });
  });

  it('no drained weight on an ordinary pack', () => {
    expect(parseLabelText('Net weight 400 g').drained).toBeNull();
  });
});

describe('every app language: per 100, kJ/kcal pair, decimal comma, net quantity', () => {
  it.each([
    ['en', 'Nutrition information per 100 g\nEnergy 1046 kJ / 250 kcal\nFat 3.5 g\nNet weight 1.5 kg', 250, 1046, { count: 1, amount: 1500, unit: 'g' }],
    ['pt-PT', 'Informação nutricional por 100 g\nEnergia 412 kJ / 98 kcal\nLípidos 0,5 g\nPeso líquido 400 g ℮', 98, 412, { count: 1, amount: 400, unit: 'g' }],
    ['es', 'Información nutricional por 100 ml\nValor energético 180 kJ / 43 kcal\nGrasas 0 g\nContenido neto 1,5 L', 43, 180, { count: 1, amount: 1500, unit: 'ml' }],
    ['fr', 'Valeurs nutritionnelles pour 100 g\nÉnergie 1 548 kJ / 370 kcal\nMatières grasses 2,1 g\nPoids net 500 g', 370, 1548, { count: 1, amount: 500, unit: 'g' }],
    ['de', 'Nährwerte pro 100 g\nBrennwert 1488 kJ / 355 kcal\nFett 1,8 g\nFüllmenge 6 x 1,5 l', 355, 1488, { count: 6, amount: 1500, unit: 'ml' }],
    ['it', 'Valori nutrizionali per 100 g\nValore energetico 1521 kJ / 359 kcal\nGrassi 1,5 g\nPeso netto 1 kg', 359, 1521, { count: 1, amount: 1000, unit: 'g' }],
    ['pl', 'Wartość odżywcza w 100 g\nWartość energetyczna 1450 kJ / 346 kcal\nTłuszcz 2,0 g\nMasa netto 0,5 kg', 346, 1450, { count: 1, amount: 500, unit: 'g' }],
    ['ru', 'Пищевая ценность на 100 г\nЭнергетическая ценность 1400 кДж / 334 ккал\nЖиры 1,2 г\nМасса нетто 800 г', 334, 1400, { count: 1, amount: 800, unit: 'g' }],
    ['ja', '栄養成分表示 100g当たり\nエネルギー 1500kJ 358kcal\nたんぱく質 7.0g\n内容量 2kg', 358, 1500, { count: 1, amount: 2000, unit: 'g' }],
    ['zh-Hans', '营养成分表 每100克\n能量 1480千焦 354千卡\n蛋白质 7.5克\n净含量：5千克', 354, 1480, { count: 1, amount: 5000, unit: 'g' }],
    ['nl', 'Voedingswaarde per 100 g\nEnergie 1520 kJ / 360 kcal\nEiwitten 12 g\nNetto-inhoud 500 g', 360, 1520, { count: 1, amount: 500, unit: 'g' }],
    ['el', 'Διατροφική αξία ανά 100 g\nΕνέργεια 1530 kJ / 366 kcal\nΠρωτεΐνες 12 g\nΚαθαρό βάρος 500 g', 366, 1530, { count: 1, amount: 500, unit: 'g' }],
  ])('%s', (_lang, text, kcal, kj, net) => {
    const r = parseLabelText(text);
    expect(r.kcalPer100).toBe(kcal);
    expect(r.kjPer100).toBe(kj);
    expect(r.net).toEqual(net);
    expect(r.warnings).not.toContain('energyMismatch');
    expect(r.warnings).not.toContain('per100Assumed');
  });

  it('per serving only, with its size: per 100 is not invented', () => {
    const r = parseLabelText('Per serving (30 g)\nEnergy 502 kJ / 120 kcal\nNet weight 375 g');
    expect(r.kcalPerServing).toBe(120);
    expect(r.servingSize).toEqual({ amount: 30, unit: 'g' });
  });

  it('per 100 g beside per serving keeps each figure in its column', () => {
    const r = parseLabelText('per 100 g   por porção (40 g)\nEnergia 1650 kJ / 394 kcal   660 kJ / 158 kcal');
    expect(r).toMatchObject({ kcalPer100: 394, kcalPerServing: 158, servingSize: { amount: 40 } });
  });

  it.each([
    ['6 x 1,5 L', 6, 1500],
    ['24 x 330 ml', 24, 330],
    ['4 x 125 g', 4, 125],
    ['2 × 0,75 l', 2, 750],
  ])('multipack %s', (text, count, amount) => {
    expect(parseLabelText(text).net).toMatchObject({ count, amount });
  });
});

describe('OCR noise seen on the tilted synthetic photos (tests/fixtures/labels)', () => {
  it('"412k/9BKkcal": lost J, B for 8, doubled k', () => {
    const r = parseLabelText('Informação nutricional por 100 g\nEnergia 412k/9BKkcal\npds 05g\nPeso líquido 400 g «*');
    expect(r).toMatchObject({ kcalPer100: 98, kjPer100: 412, net: { amount: 400, unit: 'g' } });
    expect(r.warnings).not.toContain('energyMismatch');
  });

  it('a B between letters is left alone', () => {
    expect(parseLabelText('BBQ beans per 100 g\nEnergy 98 kcal').kcalPer100).toBe(98);
  });
});

describe('the unit printed before its number', () => {
  it('"Energia kJ 247 kcal 59": the kJ figure is never taken for kcal', () => {
    const r = parseLabelText('Valori medi per 100 g\nEnergia kJ 247 kcal 59\nGrassi 0,5 g');
    expect(r).toMatchObject({ kcalPer100: 59, kjPer100: 247, kcalBasis: 'g' });
    expect(r.warnings).toEqual([]);
  });

  it('"Energia kJ 1552 / kcal 366" with a slash, and each unit on its own row', () => {
    expect(parseLabelText('per 100 g\nEnergia kJ 1552 / kcal 366')).toMatchObject({ kcalPer100: 366, kjPer100: 1552 });
    expect(parseLabelText('per 100 g\nEnergy (kJ) 380\nEnergy (kcal) 90\nFat 1 g')).toMatchObject({ kcalPer100: 90, kjPer100: 380 });
  });

  it('"kJ 380 kcal" with the kcal number lost: no value rather than 380 kcal', () => {
    expect(parseLabelText('per 100 g\nEnergy kJ 380 kcal\nFat 1 g').kcalPer100).toBeNull();
  });

  it('the usual order is read as before, with a trailing %RI', () => {
    expect(parseLabelText('per 100 g\nEnergy 1530 kJ / 366 kcal 18 %')).toMatchObject({ kcalPer100: 366, kjPer100: 1530 });
    expect(parseLabelText('per 100 g\nEnergy kJ/kcal 1530/366')).toMatchObject({ kcalPer100: 366, kjPer100: 1530 });
    expect(parseLabelText('per 100 g\nEnergy kJ 366 kcal 459 kJ 110 kcal').kcalPer100).toBe(366);
  });
});

