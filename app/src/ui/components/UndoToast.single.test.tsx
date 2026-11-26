// SPDX-License-Identifier: GPL-3.0-only
// One Undo toast at a time on the desktop web layout (docs/design/desktop-web.md §4.6 rule 5): a
// newer toast dismisses the earlier one (its action stays done). The phone layout is unchanged.
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockViewport } from '../../test/viewport';
import { setAppMode } from '../theme/mode';
import { UndoToast } from './UndoToast';

let viewport: ReturnType<typeof mockViewport> | null = null;
afterEach(() => {
  viewport?.restore();
  viewport = null;
});

function two() {
  setAppMode('md');
  const first = vi.fn();
  const second = vi.fn();
  const view = render(<UndoToast key="a" message="Used 1 × Atum" actionLabel="Undo" onAction={vi.fn()} onDismiss={first} />);
  view.rerender(
    <>
      <UndoToast key="a" message="Used 1 × Atum" actionLabel="Undo" onAction={vi.fn()} onDismiss={first} />
      <UndoToast key="b" message="Used 2 × Leite" actionLabel="Undo" onAction={vi.fn()} onDismiss={second} />
    </>,
  );
  return { first, second };
}

describe('UndoToast on desktop', () => {
  it('dismisses the earlier toast when a newer one appears', () => {
    viewport = mockViewport(1440, 900);
    const { first, second } = two();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('leaves the phone layout as it was', () => {
    viewport = mockViewport(390, 844);
    const { first, second } = two();
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });
});
