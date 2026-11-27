// SPDX-License-Identifier: GPL-3.0-only
// Final review of the label check (docs/design/label-check.md §3.4): the rules R1–R13 on the edge
// values a label or Open Food Facts can carry (zero, the smallest and the largest sizes), and the
// readiness figures that follow. No rule divides by zero, and nothing that is not a finite number
// reaches a flag's parameters or the cover.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { describe, expect, it } from 'vitest';
import { hoursCover } from '../../../src/domain/bag';
import { allMatches, applyFix, checkLabel, emptyDraft, productPatchFromDraft, type CheckInput } from '../../../src/domain/labelCheck';
import { unitKcal } from '../../../src/domain/product';
import { daysOfCover, makeCover } from '../../../src/domain/readiness';
import type { CategoryRole, LabelContext } from '../../../src/domain/types';

const values = (over: Partial<CheckInput> = {}): CheckInput => ({
  volumeMl: null, massG: null, kcalPer100: null, kcalBasis: null, kcalPerUnit: null, energySource: null, massKind: null, ...over,
});
const context = (over: Partial<LabelContext> = {}): LabelContext => ({ quantityText: null, offTags: null, kjPer100: null, drainedMassG: null, ...over });

describe('R8 with a label that lists no energy', () => {
  it('0 kcal next to 0 kJ (salt, tea, sweetener) is not "looks like kJ"', () => {
    const flags = checkLabel(values({ massG: 1000, kcalPer100: 0, kcalBasis: 'g', energySource: 'off' }), { role: 'food', ...context({ kjPer100: 0 }) });
    expect(flags.map((f) => f.id)).not.toContain('maybeKj');
  });

  it('still catches kJ stored as kcal', () => {
    const flags = checkLabel(values({ massG: 120, kcalPer100: 828, kcalBasis: 'g', energySource: 'off' }), { role: 'food', ...context({ kjPer100: 828 }) });
    expect(flags.map((f) => f.id)).toContain('maybeKj');
  });
});

describe('every rule on edge values', () => {
  const sizes = [null, 1, 5, 100, 1_000_000];
  const energies = [null, 0, 0.1, 100, 900, 3766, 100_000];
  const texts = [null, '', '0 g', '6 x 0 g', '0 x 1,5 l', '6 x 1,5 l', '120 g (0 g)', '1e999 kg', 'x'.repeat(200)];
  const roles: CategoryRole[] = ['food', 'water', 'petFood', 'other'];

  it('gives only finite numbers in every flag, and every fix leaves a row the write path accepts', () => {
    let seen = 0;
    for (const role of roles)
      for (const massG of sizes)
        for (const volumeMl of sizes)
          for (const kcalPer100 of energies)
            for (const kcalPerUnit of [null, 0, 230, 100_000])
              for (const quantityText of texts)
                for (const kj of [null, 0, 828]) {
                  const v = values({
                    massG, volumeMl, kcalPerUnit,
                    kcalPer100,
                    kcalBasis: kcalPer100 === null ? null : volumeMl !== null && massG === null ? 'ml' : 'g',
                    energySource: kcalPer100 !== null || kcalPerUnit !== null ? 'user' : null,
                  });
                  const ctx = { role, ...context({ quantityText, kjPer100: kj, drainedMassG: massG === 100 ? 60 : null }) };
                  for (const flag of allMatches(v, ctx)) {
                    seen += 1;
                    for (const [key, value] of Object.entries(flag.params)) {
                      if (typeof value === 'number') expect(Number.isFinite(value), `${flag.id}.${key}`).toBe(true);
                    }
                    for (const f of flag.fixes) {
                      const draft = { ...emptyDraft(), ...v, sizeSource: massG !== null || volumeMl !== null ? ('user' as const) : null, context: ctx };
                      const next = applyFix(draft, flag, f.id).draft;
                      const patch = productPatchFromDraft(next, '2026-11-27T09:00:00.000Z');
                      for (const key of ['massG', 'volumeMl', 'kcalPer100', 'kcalPerUnit'] as const) {
                        const n = patch[key];
                        if (n !== null) expect(Number.isFinite(n) && n >= 0, `${flag.id}/${f.id}.${key}=${n}`).toBe(true);
                      }
                      if (patch.massG !== null) expect(patch.massG).toBeGreaterThanOrEqual(1);
                      if (patch.volumeMl !== null) expect(patch.volumeMl).toBeGreaterThanOrEqual(1);
                      const kcal = unitKcal(patch);
                      if (kcal !== null) expect(Number.isFinite(kcal)).toBe(true);
                    }
                  }
                }
    expect(seen).toBeGreaterThan(1000);
  });
});

describe('cover never shows a number that is not one', () => {
  it('no need per day gives "no figure", not Infinity or NaN', () => {
    expect(daysOfCover(5000, 0)).toBeNull();
    expect(daysOfCover(0, 0)).toBeNull();
    expect(makeCover(0, 0, 14)).toMatchObject({ days: null, short: 0, met: true });
    expect(hoursCover(0, 0, 72)).toMatchObject({ hours: null, short: 0, met: true });
    expect(Number.isFinite(daysOfCover(Number.MAX_SAFE_INTEGER, 1) as number)).toBe(true);
  });
});
