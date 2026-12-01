// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — schema test for every country preset (task T6).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { describe, expect, it } from 'vitest';
import type { BuiltInCategoryId, EssentialGroup, IllustrationId, UnitId } from '../domain/types';
import en from '../i18n/locales/en/presets.json';
import ptPT from '../i18n/locales/pt-PT/presets.json';
import {
  FALLBACK_PRESET_ID,
  getPreset,
  getPresetProvenance,
  hasPreset,
  listPresets,
  type Provenance,
} from './index';

const CATEGORY_IDS = [
  'cat_water', 'cat_food', 'cat_medicine', 'cat_light_power', 'cat_fuel_cooking', 'cat_pets', 'cat_tools_other',
] as const satisfies readonly BuiltInCategoryId[];
const ILLUSTRATION_IDS = [
  'goBag', 'waterTank', 'bottledWater', 'cans', 'riceBucket', 'firstAidKit', 'batteries', 'headlamp',
  'radio', 'stove', 'waterFilter', 'clipboard', 'petFood', 'toolbox',
] as const satisfies readonly IllustrationId[];
const GROUPS = ['firstAid', 'lightPower', 'documents', 'personal', 'safety', 'supplies'] as const satisfies readonly EssentialGroup[];
const UNIT_IDS = [
  'unit', 'bottle', 'can', 'carton', 'pack', 'jar', 'bar', 'bag', 'box', 'tablet', 'kit', 'cartridge', 'battery', 'roll', 'container',
] as const satisfies readonly UnitId[];
// Compile-time exhaustiveness: fails to type-check if types.ts gains a value not listed above.
type Missing<A, B extends readonly unknown[]> = Exclude<A, B[number]>;
const _cats: [Missing<BuiltInCategoryId, typeof CATEGORY_IDS>] extends [never] ? true : never = true;
const _ills: [Missing<IllustrationId, typeof ILLUSTRATION_IDS>] extends [never] ? true : never = true;
void _cats;
void _ills;

const LOCALES: Record<string, unknown> = { en, 'pt-PT': ptPT };

function lookup(bundle: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), bundle);
}
function expectString(key: string) {
  for (const [lang, bundle] of Object.entries(LOCALES)) {
    const value = lookup(bundle, key);
    expect(typeof value === 'string' && value.trim().length > 0, `presets:${key} missing in ${lang}`).toBe(true);
  }
}
function leafKeys(node: unknown, prefix = ''): string[] {
  if (!node || typeof node !== 'object') return [prefix];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => leafKeys(v, prefix ? `${prefix}.${k}` : k));
}
const isHttps = (u: string) => /^https:\/\/[^\s/]+\.[^\s/]+\//.test(u);
const isLocalDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

const presets = listPresets();

describe('preset registry', () => {
  it('registers pt and custom, with custom last', () => {
    const ids = presets.map((p) => p.id);
    expect(ids).toContain('pt');
    expect(ids).toContain('custom');
    expect(ids[ids.length - 1]).toBe('custom');
  });

  it('has unique preset ids and exactly one preset without a country', () => {
    const ids = presets.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(presets.filter((p) => p.countryCode === null).map((p) => p.id)).toEqual([FALLBACK_PRESET_ID]);
  });

  it('getPreset returns by id and falls back to custom for unknown ids', () => {
    expect(getPreset('pt').id).toBe('pt');
    expect(hasPreset('xx')).toBe(false);
    expect(getPreset('xx').id).toBe('custom');
  });

  it('locales have the same presets.json keys', () => {
    expect(leafKeys(ptPT).sort()).toEqual(leafKeys(en).sort());
  });
});

describe.each(presets.map((p) => [p.id, p] as const))('preset %s', (id, preset) => {
  const provenance = getPresetProvenance(id)!;

  it('has valid top-level fields and strings', () => {
    expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
    if (preset.countryCode !== null) {
      expect(preset.countryCode).toMatch(/^[A-Z]{2}$/);
      expect(id).toBe(preset.countryCode.toLowerCase());
    }
    expectString(preset.nameKey);
    if (preset.disclaimerKey) expectString(preset.disclaimerKey);
    // Same range as Settings.waterMlPerPersonPerDay.
    expect(Number.isInteger(preset.waterMlPerPersonPerDay)).toBe(true);
    expect(preset.waterMlPerPersonPerDay % 500).toBe(0);
    expect(preset.waterMlPerPersonPerDay).toBeGreaterThanOrEqual(500);
    expect(preset.waterMlPerPersonPerDay).toBeLessThanOrEqual(20000);
    expect(Number.isInteger(preset.targetDays)).toBe(true);
    expect(preset.targetDays).toBeGreaterThanOrEqual(1);
    expect(preset.targetDays).toBeLessThanOrEqual(365);
  });

  it('has a complete source when it has one', () => {
    if (preset.source === null) return;
    expect(preset.source.publisher.trim().length).toBeGreaterThan(0);
    expect(isHttps(preset.source.url), preset.source.url).toBe(true);
    expect(isLocalDate(preset.source.verifiedOn)).toBe(true);
    expectString(preset.source.titleKey);
    expect(preset.disclaimerKey, 'a preset citing an official source shows a non-affiliation disclaimer').not.toBeNull();
  });

  it('has valid essentials', () => {
    const ids = preset.essentials.map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(preset.essentials.filter((e) => e.rule.kind === 'waterTarget').length).toBeLessThanOrEqual(1);
    expect(preset.essentials.filter((e) => e.rule.kind === 'foodTarget').length).toBeLessThanOrEqual(1);
    for (const e of preset.essentials) {
      expect(e.id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(e.labelKey).toBe(`essentials.${e.id}.label`);
      expectString(e.labelKey);
      expect(CATEGORY_IDS as readonly string[]).toContain(e.categoryId);
      if (e.illustrationId !== null) expect(ILLUSTRATION_IDS as readonly string[]).toContain(e.illustrationId);
      expect(['linkedProducts', 'waterTarget', 'foodTarget']).toContain(e.rule.kind);
      expect(Number.isInteger(e.base) && e.base >= 0, `${e.id}.base`).toBe(true);
      expect(Number.isInteger(e.perPerson) && e.perPerson >= 0, `${e.id}.perPerson`).toBe(true);
      if (e.rule.kind === 'linkedProducts') {
        // Needed quantity must be positive for every household size (people >= 1).
        expect(e.base + e.perPerson, `${e.id} needs a positive quantity`).toBeGreaterThan(0);
      } else {
        expect([e.base, e.perPerson], `${e.id}: quantities are ignored for target rules`).toEqual([0, 0]);
        expect(e.categoryId).toBe(e.rule.kind === 'waterTarget' ? 'cat_water' : 'cat_food');
      }
      // add-essentials.md E 10: the picker's group, the expiry question and the unit of a new product.
      expect(GROUPS as readonly string[], `${e.id}.group`).toContain(e.group);
      expectString(`groups.${e.group}`);
      expect(typeof e.expires, `${e.id}.expires`).toBe('boolean');
      expect(UNIT_IDS as readonly string[], `${e.id}.unit`).toContain(e.unit);
      if (e.rule.kind !== 'linkedProducts') expect(e.group, `${e.id}: target lines are water and food`).toBe('supplies');
    }
  });

  it('records the provenance of every value', () => {
    expect(provenance).toBeDefined();
    const linked = preset.essentials.filter((e) => e.rule.kind === 'linkedProducts').map((e) => e.id);
    expect(Object.keys(provenance.essentials).sort()).toEqual(preset.essentials.map((e) => e.id).sort());
    expect(Object.keys(provenance.quantities).sort()).toEqual([...linked].sort());
  });

  it('attributes values to an official source only with a source URL and quotes', () => {
    const all: Array<[string, Provenance]> = [
      ['waterMlPerPersonPerDay', provenance.waterMlPerPersonPerDay],
      ['targetDays', provenance.targetDays],
      ...Object.entries(provenance.essentials).map(([k, v]) => [`essentials.${k}`, v] as [string, Provenance]),
      ...Object.entries(provenance.quantities).map(([k, v]) => [`quantities.${k}`, v] as [string, Provenance]),
    ];
    for (const [what, p] of all) {
      if (p.kind === 'official') {
        expect(preset.source, `${what} is official but the preset has no source`).not.toBeNull();
        expect(isHttps(p.sourceUrl), `${what}: source URL`).toBe(true);
        expect(p.quotePt.trim().length, `${what}: Portuguese quote`).toBeGreaterThan(0);
        expect(p.quoteEn.trim().length, `${what}: English translation`).toBeGreaterThan(0);
      } else if (p.kind === 'pendingVerification') {
        // Unverified values must not be presented as official guidance.
        expect(preset.source, `${what} is pending verification, so the preset must not cite a source yet`).toBeNull();
        expect(isHttps(p.candidateSourceUrl), `${what}: candidate URL`).toBe(true);
        expect(p.note.trim().length).toBeGreaterThan(0);
      } else {
        expect(p.kind).toBe('appDefault');
        expect(p.note.trim().length).toBeGreaterThan(0);
      }
    }
    if (preset.countryCode === null) {
      expect(preset.source).toBeNull();
      expect(all.every(([, p]) => p.kind === 'appDefault')).toBe(true);
    }
  });
});
