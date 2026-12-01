// SPDX-License-Identifier: GPL-3.0-only
// The essentials picker's pure rules (docs/design/add-essentials.md E 5, E 6, E 7.3, E 7.4, E 14):
// line states, groups and their order, search, link candidates, the next line and the start quantity,
// on the sample household (custom preset) and the go-bag fixture (Portugal, Appendix B).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { describe, expect, it } from 'vitest';
import {
  bagKitStatus,
  computeHomeReadiness,
  homeCountedBatches,
  liveBags,
} from '../../../src/domain/bag';
import { essentialsCounts, essentialsStatus } from '../../../src/domain/essentials';
import {
  GROUP_ORDER,
  lineState,
  linkableLine,
  linkCandidates,
  nameSuggestion,
  nextLine,
  normaliseText,
  pickerOrder,
  pickerSections,
  searchLines,
  startQuantity,
  stillToAdd,
} from '../../../src/domain/essentialsPicker';
import type { EssentialStatus, Location } from '../../../src/domain/types';
import { getPreset } from '../../../src/presets';
import en from '../../../src/i18n/locales/en/presets.json';
import pt from '../../../src/i18n/locales/pt-PT/presets.json';
import { makeBatch, makeProduct, sampleHouseholdData } from '../../fixtures/sample-household';
import { sampleBagData } from '../../fixtures/sample-household-bag';

const PT = getPreset('pt');
const CUSTOM = getPreset('custom');
const label = (bundle: typeof en) => (item: { labelKey: string }) =>
  (
    (bundle.essentials as Record<string, { label: string }>)[
      item.labelKey.split('.')[1] as string
    ] as { label: string }
  ).label;

function homeStatuses(
  data: typeof sampleHouseholdData | typeof sampleBagData,
  preset = getPreset(data.settings.countryPresetId),
) {
  const readiness = computeHomeReadiness({ ...data });
  return essentialsStatus(
    preset.essentials,
    data.household,
    data.products,
    homeCountedBatches(data.batches, data.locations),
    readiness,
  );
}

const status = (
  id: string,
  have: number,
  needed: number,
  over: Partial<EssentialStatus['item']> = {},
): EssentialStatus => {
  const item = { ...(PT.essentials.find((e) => e.id === id) ?? PT.essentials[2]!), ...over, id };
  return { item, have, needed, met: have >= needed };
};

describe('lineState (E 5.1)', () => {
  it('is missing at 0, partial in between and done when met', () => {
    expect(lineState(status('radio', 0, 1))).toBe('missing');
    expect(lineState(status('clothes', 1, 3))).toBe('partial');
    expect(lineState(status('clothes', 3, 3))).toBe('done');
    expect(lineState(status('clothes', 4, 3))).toBe('done');
  });

  it('target lines are missing until met, then done', () => {
    expect(lineState(status('water', 0, 1))).toBe('missing');
    expect(lineState(status('water', 1, 1))).toBe('done');
  });

  it('a placeholder (linked, no batches) leaves its line missing', () => {
    const data = {
      ...sampleBagData,
      products: [
        ...sampleBagData.products,
        makeProduct('p_placeholder', {
          name: 'Rádio',
          categoryId: 'cat_light_power',
          essentialId: 'radio',
        }),
      ],
    };
    const radio = homeStatuses(data).find((s) => s.item.id === 'radio')!;
    expect(lineState(radio)).toBe('missing');
  });
});

describe('pickerSections (E 5.3)', () => {
  it('Portugal: groups in order, supplies last, empty groups dropped, met lines under "Have already"', () => {
    const statuses = homeStatuses(sampleBagData);
    const { groups, have } = pickerSections(statuses);
    // Both first-aid lines are met, so that group is not shown.
    expect(groups.map((g) => g.group)).toEqual([
      'lightPower',
      'documents',
      'personal',
      'safety',
      'supplies',
    ]);
    // First-aid kit, usual medication (paracetamol), torch and the documents copies are met.
    expect(have.map((s) => s.item.id)).toEqual(['firstAidKit', 'medication', 'torch', 'documents']);
    expect(groups.flatMap((g) => g.lines).every((s) => !s.met)).toBe(true);
    expect(groups[groups.length - 1]!.lines.map((s) => s.item.id)).toEqual(['water', 'food']);
  });

  it('drops a group with no unmet line', () => {
    const statuses = PT.essentials.map((item) => ({
      item,
      have: item.group === 'firstAid' ? 5 : 0,
      needed: 1,
      met: item.group === 'firstAid',
    }));
    expect(pickerSections(statuses).groups.map((g) => g.group)).not.toContain('firstAid');
  });

  it('puts missing before partial inside a group, then the preset order', () => {
    const statuses = [status('hygiene', 0, 1), status('clothes', 1, 3), status('radio', 0, 1)];
    const personal = pickerSections(statuses).groups.find((g) => g.group === 'personal')!;
    expect(personal.lines.map((s) => s.item.id)).toEqual(['hygiene', 'clothes']);
    const flipped = [status('clothes', 1, 3), status('hygiene', 0, 1)];
    expect(pickerSections(flipped).groups[0]!.lines.map((s) => s.item.id)).toEqual([
      'hygiene',
      'clothes',
    ]);
  });

  it('keeps "Have already" in the preset order', () => {
    const statuses = [status('torch', 1, 1), status('medication', 1, 1), status('radio', 0, 1)];
    expect(pickerSections(statuses).have.map((s) => s.item.id)).toEqual(['torch', 'medication']);
  });

  it('works for the custom preset', () => {
    const statuses = homeStatuses(sampleHouseholdData, CUSTOM);
    const { groups, have } = pickerSections(statuses);
    expect([...groups.flatMap((g) => g.lines), ...have]).toHaveLength(CUSTOM.essentials.length);
    expect(groups.map((g) => g.group)).toEqual(
      GROUP_ORDER.filter((g) => groups.some((x) => x.group === g)),
    );
  });
});

describe("the counts are the Dashboard's and the bag view's", () => {
  it('At home: still to add is total − met, as essentialsCounts', () => {
    const statuses = homeStatuses(sampleBagData);
    const { met, total } = essentialsCounts(statuses);
    expect(stillToAdd(statuses)).toBe(total - met);
    expect(pickerOrder(statuses)).toHaveLength(total - met);
  });

  it('a bag: the same numbers as bagKitStatus (fixture B: 3 of 11)', () => {
    const bag = liveBags(sampleBagData.locations)[0]!;
    const kit = bagKitStatus(
      bag,
      PT.kit,
      sampleBagData.household,
      sampleBagData.products,
      sampleBagData.batches,
    )!;
    expect([kit.met, kit.total]).toEqual([3, 11]);
    expect(stillToAdd(kit.statuses)).toBe(8);
    expect(pickerSections(kit.statuses).have).toHaveLength(3);
    expect(pickerSections(kit.statuses).groups.map((g) => g.group)).not.toContain('supplies');
  });
});

describe('searchLines (E 5.6)', () => {
  const statuses = homeStatuses(sampleBagData);
  it('ignores case and accents: "radio" finds "Rádio"', () => {
    expect(
      searchLines(statuses, 'radio', label(pt as typeof en), 'pt-PT').map((s) => s.item.id),
    ).toEqual(['radio']);
    expect(
      searchLines(statuses, 'RÁDIO', label(pt as typeof en), 'pt-PT').map((s) => s.item.id),
    ).toEqual(['radio']);
  });

  it('includes done lines, after the unmet ones', () => {
    const hits = searchLines(statuses, 'o', label(en), 'en').map((s) => s.item.id);
    const firstDone = hits.findIndex((id) => statuses.find((s) => s.item.id === id)!.met);
    expect(firstDone).toBeGreaterThan(0);
    expect(hits.slice(firstDone).every((id) => statuses.find((s) => s.item.id === id)!.met)).toBe(
      true,
    );
    expect(hits).toContain('torch');
  });

  it('finds nothing for an empty query or a word not on the list', () => {
    expect(searchLines(statuses, '  ', label(en), 'en')).toEqual([]);
    expect(searchLines(statuses, 'candles', label(en), 'en')).toEqual([]);
  });

  it('normaliseText strips marks and lower-cases', () => {
    expect(normaliseText('  Cópia de Documentos ', 'pt-PT')).toBe('copia de documentos');
  });
});

describe('linkCandidates (E 6)', () => {
  const radio = PT.essentials.find((e) => e.id === 'radio')!;
  const locations = sampleBagData.locations;
  const extra = [
    makeProduct('p_radio', { name: 'Rádio portátil', categoryId: 'cat_light_power' }),
    makeProduct('p_jerr', {
      name: 'Radio jerrican',
      categoryId: 'cat_water',
      kind: 'waterContainer',
      unit: 'container',
    }),
    makeProduct('p_linked', {
      name: 'Radio velho',
      categoryId: 'cat_light_power',
      essentialId: 'torch',
    }),
    makeProduct('p_nostock', { name: 'Radio sem stock', categoryId: 'cat_light_power' }),
  ];
  const batches = [
    ...sampleBagData.batches,
    makeBatch('b_radio', { productId: 'p_radio', locationId: 'loc_garage', quantity: 1 }),
    makeBatch('b_jerr', {
      productId: 'p_jerr',
      locationId: 'loc_garage',
      quantity: 1,
      filledOn: '2026-11-01',
    }),
    makeBatch('b_linked', { productId: 'p_linked', locationId: 'loc_garage', quantity: 1 }),
  ];
  const products = [...sampleBagData.products, ...extra];
  const labels = ['Rádio', 'Radio'];

  it('lists unlinked products in stock in the scope, name matches first; never water containers', () => {
    const c = linkCandidates(
      radio,
      products,
      batches,
      { kind: 'home', locations },
      labels,
      'pt-PT',
    );
    const ids = c.inCategory.map((x) => x.product.id);
    expect(ids[0]).toBe('p_radio');
    expect(c.inCategory[0]!.nameMatch).toBe(true);
    expect(ids).not.toContain('p_linked');
    expect(ids).not.toContain('p_nostock');
    expect([...ids, ...c.other.map((x) => x.product.id)]).not.toContain('p_jerr');
    // Pilhas AA (light and power, in the bag that counts at home) is a candidate without a match.
    expect(ids).toContain('p_pilhas');
    expect(c.inCategory.find((x) => x.product.id === 'p_pilhas')!.nameMatch).toBe(false);
  });

  it('puts other categories in their own list', () => {
    const c = linkCandidates(
      radio,
      products,
      batches,
      { kind: 'home', locations },
      labels,
      'pt-PT',
    );
    expect(c.other.every((x) => x.product.categoryId !== 'cat_light_power')).toBe(true);
    expect(c.other.length).toBeGreaterThan(0);
  });

  it('a bag scope lists only what is in the bag', () => {
    const c = linkCandidates(
      radio,
      products,
      batches,
      { kind: 'bag', bagId: 'loc_go_bag' },
      labels,
      'pt-PT',
    );
    const all = [...c.inCategory, ...c.other];
    expect(all.every((x) => x.locationId === 'loc_go_bag')).toBe(true);
    expect(all.map((x) => x.product.id)).not.toContain('p_radio');
  });

  it('a home scope leaves out stock in a bag that does not count at home', () => {
    const noHome: Location[] = locations.map((l) =>
      l.id === 'loc_go_bag' ? { ...l, countsTowardHome: false } : l,
    );
    const c = linkCandidates(
      radio,
      products,
      batches,
      { kind: 'home', locations: noHome },
      labels,
      'pt-PT',
    );
    expect(c.inCategory.map((x) => x.product.id)).not.toContain('p_pilhas');
  });

  it('nameSuggestion: the one match, or none when there are none or several', () => {
    const one = linkCandidates(
      radio,
      products,
      batches,
      { kind: 'home', locations },
      labels,
      'pt-PT',
    );
    expect(nameSuggestion(one)?.product.id).toBe('p_radio');
    const two = linkCandidates(
      radio,
      [
        ...products,
        makeProduct('p_radio2', { name: 'Radio a pilhas', categoryId: 'cat_tools_other' }),
      ],
      [
        ...batches,
        makeBatch('b_radio2', { productId: 'p_radio2', locationId: 'loc_pantry', quantity: 1 }),
      ],
      { kind: 'home', locations },
      labels,
      'pt-PT',
    );
    expect(nameSuggestion(two)).toBeNull();
    expect(nameSuggestion({ inCategory: [], other: [] })).toBeNull();
  });
});

describe('nextLine (E 7.4)', () => {
  const statuses = homeStatuses(sampleBagData);
  it('is the next unmet line after this one in picker order', () => {
    const order = pickerOrder(statuses)
      .filter((s) => s.item.rule.kind === 'linkedProducts')
      .map((s) => s.item.id);
    expect(nextLine(statuses, order[0]!)?.item.id).toBe(order[1]);
  });

  it('wraps round and skips water and food', () => {
    const order = pickerOrder(statuses)
      .filter((s) => s.item.rule.kind === 'linkedProducts')
      .map((s) => s.item.id);
    expect(nextLine(statuses, order[order.length - 1]!)?.item.id).toBe(order[0]);
    for (let i = 0; i < order.length; i++)
      expect(['water', 'food']).not.toContain(nextLine(statuses, order[i]!)?.item.id);
  });

  it('works from a line that is now met', () => {
    expect(nextLine(statuses, 'torch')?.item.id).toBe('powerBank');
  });

  it('is null when no other line is unmet', () => {
    const last = [
      status('radio', 0, 1),
      status('torch', 1, 1),
      status('water', 0, 1, { rule: { kind: 'waterTarget' }, group: 'supplies' }),
    ];
    expect(nextLine(last, 'radio')).toBeNull();
  });
});

describe('startQuantity (E 7.3)', () => {
  it('is what is still needed, at least 1', () => {
    expect(startQuantity({ needed: 3, have: 1 })).toBe(2);
    expect(startQuantity({ needed: 1, have: 0 })).toBe(1);
    expect(startQuantity({ needed: 1, have: 4 })).toBe(1);
  });
});

describe('Portugal preset fields (E 7.2, E 16 Q4 and Q11)', () => {
  it('asks the expiry only for the first-aid kit, medication, hygiene and the extinguisher', () => {
    const asked = PT.essentials
      .filter((e) => e.rule.kind === 'linkedProducts' && e.expires)
      .map((e) => e.id);
    expect(asked.sort()).toEqual(['extinguisher', 'firstAidKit', 'hygiene', 'medication']);
  });

  it('starts the first-aid kit as a kit, medication as a box, the rest as units', () => {
    const units = Object.fromEntries(PT.essentials.map((e) => [e.id, e.unit]));
    expect(units['firstAidKit']).toBe('kit');
    expect(units['medication']).toBe('box');
    expect(units['clothes']).toBe('unit');
  });
});

describe('the line a scanned product may be linked to (E 4, "unknown id")', () => {
  const lists = [...PT.kit, ...PT.essentials];

  it('a line of linked products of this checklist', () => {
    expect(linkableLine('radio', lists)).toBe('radio');
  });

  it('an unknown id, a target line and no id link nothing', () => {
    const target = PT.essentials.find((e) => e.rule.kind !== 'linkedProducts');
    expect(target).toBeDefined();
    expect(linkableLine('not-a-line', lists)).toBeNull();
    expect(linkableLine(target?.id, lists)).toBeNull();
    expect(linkableLine(null, lists)).toBeNull();
    expect(linkableLine('', lists)).toBeNull();
  });
});
