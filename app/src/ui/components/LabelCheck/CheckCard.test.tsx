// SPDX-License-Identifier: GPL-3.0-only
// The check card (docs/design/label-check.md §3.2–§3.4, §8) in its four states: clean, flagged,
// empty and editing; a fix applies and the flag closes; an edit sets the source to "Typed by you";
// a new flag is announced once in a polite live region; nothing for a camera reading is rendered.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { draftFromCache, emptyDraft, type CheckRole } from '../../../domain/labelCheck';
import type { LabelDraft, ScanCacheEntry } from '../../../domain/types';
import { initI18n } from '../../../i18n';
import { setAppMode } from '../../theme/mode';
import { CheckCard, type CheckChange } from './CheckCard';

beforeAll(async () => {
  await initI18n('en');
  setAppMode('ios');
});
afterEach(() => cleanup());

const RICE: ScanCacheEntry = {
  barcode: '5601234000011',
  status: 'found',
  fetchedAt: '2026-11-20T10:00:00.000Z',
  name: 'Arroz agulha',
  brand: null,
  quantityText: '1 kg',
  volumeMl: null,
  massG: 1000,
  kcalPer100: 350,
  kcalBasis: 'g',
  categoryHint: 'cat_food',
  lang: 'pt',
};
const WATER_PACK: ScanCacheEntry = { ...RICE, name: 'Água', quantityText: '6 x 1,5 l', massG: null, volumeMl: 9000, kcalPer100: null, kcalBasis: null, categoryHint: 'cat_water' };

function Host({ initial, role, onChange }: { initial: LabelDraft; role: CheckRole; onChange?: (d: LabelDraft, r: CheckChange) => void }) {
  const [draft, setDraft] = useState(initial);
  return (
    <CheckCard
      draft={draft}
      role={role}
      mode="add"
      system="metric"
      onChange={(next, reason) => {
        setDraft(next);
        onChange?.(next, reason);
      }}
    />
  );
}

describe('CheckCard', () => {
  it('clean: size and energy with their source, the result line, no flag', () => {
    render(<Host initial={draftFromCache(RICE)} role="food" />);
    const size = screen.getByTestId('chk-size');
    expect(size).toHaveTextContent('Size of one1 kgFrom Open Food Facts');
    expect(size).toHaveAccessibleName('Size of one: 1 kg, From Open Food Facts. Edit');
    expect(screen.getByTestId('energy-row')).toHaveTextContent('350 kcal per 100 g');
    expect(screen.getByTestId('chk-result')).toHaveTextContent('Counts as 3,500 kcal each');
    expect(screen.queryByRole('group')).toBeNull();
    // §4: no camera entry in this build, not even a disabled one.
    expect(screen.queryByText(/label/i, { selector: 'button' })).toBeNull();
  });

  it('flagged: the pack of 6, its words and fixes; "Single ones" applies and the flag closes', () => {
    const onChange = vi.fn();
    render(<Host initial={draftFromCache(WATER_PACK)} role="water" onChange={onChange} />);
    const flag = screen.getByRole('group', { name: 'This looks like a pack of 6' });
    expect(flag).toHaveTextContent('9 L is the whole pack; each one is 1.5 L.');
    expect(screen.getByTestId('chk-size')).toHaveTextContent('Check');
    expect(screen.getByTestId('chk-size')).toHaveTextContent('From Open Food Facts · listed as “6 x 1,5 l”');
    const fixes = within(flag).getAllByRole('button').map((b) => b.textContent);
    expect(fixes).toEqual(['Single ones · 1.5 L each', 'Whole packs · 9 L each']);
    expect(screen.getByTestId('chk-live')).toHaveTextContent('This looks like a pack of 6');

    fireEvent.click(within(flag).getByText('Single ones · 1.5 L each'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ volumeMl: 1500, packCount: 6, checked: true }), 'fix');
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByTestId('chk-size')).toHaveTextContent('1.5 LTyped by you');
    expect(screen.getByTestId('chk-result')).toHaveTextContent('Counts as 1.5 L each');
  });

  it('empty: "Not set", "No size yet" with "Type it", and the not-counted line', () => {
    render(<Host initial={emptyDraft()} role="food" />);
    expect(screen.getByTestId('chk-size')).toHaveTextContent('Not set');
    expect(screen.getByTestId('energy-row')).toHaveTextContent('Not set');
    expect(screen.getByRole('group', { name: 'No size yet' })).toBeInTheDocument();
    expect(screen.getByTestId('chk-result')).toHaveTextContent('Not counted in food cover yet');
    fireEvent.click(screen.getByTestId('chk-fix-typeIt'));
    expect(screen.getByTestId('chk-edit-size')).toBeInTheDocument();
  });

  it('editing: per 100 g first with the sum; Done sets the source to "Typed by you"; Escape cancels', () => {
    const onChange = vi.fn();
    render(<Host initial={{ ...emptyDraft(), massG: 400, sizeSource: 'user' }} role="food" onChange={onChange} />);
    fireEvent.click(screen.getByTestId('energy-row'));
    const edit = screen.getByTestId('chk-edit-energy');
    expect(within(edit).getByTestId('chk-mode-per100')).toHaveAttribute('aria-pressed', 'true');
    const input = within(edit).getByLabelText('Energy, as printed on the label');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: '98' } });
    expect(edit).toHaveTextContent('98 × 400 g ÷ 100 = 392 kcal each');
    expect(edit).toHaveTextContent('Use the kcal figure, not kJ.');
    fireEvent.click(within(edit).getByTestId('chk-done-energy'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ kcalPer100: 98, kcalBasis: 'g', kcalPerUnit: null, energySource: 'user' }), 'edit');
    expect(screen.getByTestId('energy-row')).toHaveTextContent('98 kcal per 100 gTyped by you');
    expect(screen.getByTestId('chk-result')).toHaveTextContent('Counts as 392 kcal each');

    fireEvent.click(screen.getByTestId('chk-size'));
    fireEvent.change(screen.getByTestId('chk-input-size'), { target: { value: 'lots' } });
    fireEvent.click(screen.getByTestId('chk-done-size'));
    expect(screen.getByRole('alert')).toHaveTextContent('Type a size like 400 g or 1.5 L.');
    fireEvent.keyDown(screen.getByTestId('chk-input-size'), { key: 'Escape' });
    expect(screen.queryByTestId('chk-edit-size')).toBeNull();
  });

  it('"for the whole pack" stores kcal per unit; typed 1640 per 100 g is flagged as kJ', () => {
    const onChange = vi.fn();
    render(<Host initial={{ ...emptyDraft(), massG: 400, sizeSource: 'user' }} role="food" onChange={onChange} />);
    fireEvent.click(screen.getByTestId('energy-row'));
    fireEvent.click(screen.getByTestId('chk-mode-pack'));
    fireEvent.change(screen.getByTestId('chk-input-energy'), { target: { value: '392' } });
    fireEvent.click(screen.getByTestId('chk-done-energy'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ kcalPerUnit: 392, kcalPer100: null }), 'edit');
    expect(screen.getByTestId('energy-row')).toHaveTextContent('392 kcal for the whole pack');

    fireEvent.click(screen.getByTestId('energy-row'));
    fireEvent.click(screen.getByTestId('chk-mode-per100'));
    fireEvent.change(screen.getByTestId('chk-input-energy'), { target: { value: '1640' } });
    fireEvent.click(screen.getByTestId('chk-done-energy'));
    const flag = screen.getByRole('group', { name: 'This looks like kJ' });
    expect(flag).toHaveTextContent('1,640 looks like kJ. In kcal that is 392.');
    fireEvent.click(within(flag).getByText('Use 392 kcal'));
    expect(screen.getByTestId('energy-row')).toHaveTextContent('392 kcal per 100 g');
  });

  it('tins with two weights: no default, both answers name their kcal', () => {
    const tuna = draftFromCache({ ...RICE, quantityText: '120 g (78 g)', massG: 120, kcalPer100: 197 });
    render(<Host initial={tuna} role="food" />);
    const flag = screen.getByRole('group', { name: 'This pack has two weights' });
    const buttons = within(flag).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Drained · 78 g = 154 kcal each', 'Net · 120 g = 236 kcal each']);
    // No default: neither is drawn as the primary button.
    expect(buttons.every((b) => b.classList.contains('mp-chk__fix--alt'))).toBe(true);
  });
});
