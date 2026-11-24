// SPDX-License-Identifier: GPL-3.0-only
// "Start from the recommended checklist" (docs/architecture.md 8.11) over fake-indexeddb.
import { beforeEach, describe, expect, it } from 'vitest';
import { getPreset } from '../../../presets';
import { createFakeServices } from '../../../services/services.fake';
import { setupData, type Harness } from '../../../test/dataHarness';
import { placeholdersToCreate, startFromChecklist } from './checklist';

let h: Harness;
const preset = getPreset('custom');
const linked = preset.essentials.filter((e) => e.rule.kind === 'linkedProducts');
const label = (item: { id: string }) => `Label ${item.id}`;

beforeEach(async () => {
  h = await setupData();
});

describe('placeholdersToCreate', () => {
  it('one per linkedProducts line; water and food targets are not products', () => {
    const made = placeholdersToCreate(preset.essentials, [], label);
    expect(made.map((p) => p.essentialId)).toEqual(linked.map((e) => e.id));
    expect(made.map((p) => p.essentialId)).not.toContain('water');
    expect(made.map((p) => p.essentialId)).not.toContain('food');
  });

  it('skips lines that already have a live linked product, not tombstoned ones', () => {
    const made = placeholdersToCreate(
      preset.essentials,
      [
        { essentialId: 'torch', deletedAt: null },
        { essentialId: 'radio', deletedAt: '2026-11-01T00:00:00.000Z' },
      ],
      label,
    );
    const ids = made.map((p) => p.essentialId);
    expect(ids).not.toContain('torch');
    expect(ids).toContain('radio');
  });

  it('uses the translated label as the name and the line category', () => {
    const [first] = placeholdersToCreate(preset.essentials, [], label);
    expect(first).toMatchObject({
      name: `Label ${first!.essentialId}`,
      source: 'preset',
      categoryId: linked[0]!.categoryId,
      barcode: null,
    });
  });
});

describe('startFromChecklist', () => {
  it('creates the placeholders with no batches, and a second run creates none', async () => {
    const { repositories } = createFakeServices(h.clock);
    const created = await startFromChecklist(repositories.products, preset.essentials, [], label);
    expect(created).toBe(linked.length);

    const products = await repositories.products.list();
    expect(products).toHaveLength(linked.length);
    expect(products.every((p) => p.source === 'preset' && p.deletedAt === null)).toBe(true);
    expect(products.map((p) => p.essentialId).sort()).toEqual(linked.map((e) => e.id).sort());
    expect(await repositories.batches.list()).toHaveLength(0);

    const again = await startFromChecklist(repositories.products, preset.essentials, products, label);
    expect(again).toBe(0);
    expect(await repositories.products.list()).toHaveLength(linked.length);
  });
});
