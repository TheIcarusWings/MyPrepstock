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
      kcalPerServing: null,
      servingSize: null,
      kcalPerPack: null,
      net: null,
      warnings: [],
    });
  });
});
