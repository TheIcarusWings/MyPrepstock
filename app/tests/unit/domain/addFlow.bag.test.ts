// SPDX-License-Identifier: GPL-3.0-only
// The add flow started from a bag (docs/design/go-bag.md G 8.5 rule 2): the bag is the location from
// the first step and the `loc` step is skipped; a kit gap row starts a named, categorised, linked item.
import { describe, expect, it } from 'vitest';
import { addFlowReducer, initialAddFlowState, stepOrder, summaryChips } from '../../../src/domain/addFlow';
import type { AddFlowState } from '../../../src/domain/types';
import { sampleProducts } from '../../fixtures/sample-household';

const ctx = { today: '2026-11-24' };
const start = (event: Parameters<typeof addFlowReducer>[1]): AddFlowState => addFlowReducer(initialAddFlowState(), event, ctx);

describe('add flow with a preset bag (G 8.5)', () => {
  it('skips the location step and shows the Location chip from the first step', () => {
    const s = start({ type: 'start', kind: 'manual', locationId: 'loc_go_bag' });
    expect(s).toMatchObject({ locationId: 'loc_go_bag', presetLocationId: 'loc_go_bag', step: 'name' });
    expect(stepOrder(s)).toEqual(['name', 'cat', 'exp', 'qty', 'saved']);
    expect(summaryChips(s).map((c) => c.id)).toContain('location');
  });

  it('a known product with another usual place still goes into the bag', () => {
    const product = sampleProducts.find((p) => p.id === 'p_agua15');
    const s = start({ type: 'start', kind: 'known', product, locationId: 'loc_go_bag' });
    expect(s.locationId).toBe('loc_go_bag');
    expect(stepOrder(s)).not.toContain('loc');
  });

  it('a kit gap row names the item, sets its category, links it and skips the category step', () => {
    const s = start({
      type: 'start',
      kind: 'manual',
      locationId: 'loc_go_bag',
      preset: { name: 'Radio', categoryId: 'cat_light_power', essentialId: 'radio' },
    });
    expect(s).toMatchObject({ name: 'Radio', categoryId: 'cat_light_power', essentialId: 'radio' });
    expect(stepOrder(s)).toEqual(['name', 'exp', 'qty', 'saved']);
  });

  it('without a preset nothing changes', () => {
    const s = start({ type: 'start', kind: 'manual' });
    expect(stepOrder(s)).toEqual(['name', 'cat', 'exp', 'qty', 'loc', 'saved']);
    expect(s.presetLocationId).toBeNull();
  });
});
