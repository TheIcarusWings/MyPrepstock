// SPDX-License-Identifier: GPL-3.0-only
// UndoToast lasts 6 s (docs/architecture.md 4.8) and Stepper stops at its range (16.4 E5).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAppMode } from '../theme/mode';
import { Stepper } from './Stepper';
import { UNDO_TOAST_MS, UndoToast } from './UndoToast';

describe('UndoToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setAppMode('ios');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is 6 seconds', () => {
    expect(UNDO_TOAST_MS).toBe(6000);
  });

  it('calls onDismiss at 6000 ms and not before', () => {
    const onDismiss = vi.fn();
    render(<UndoToast message="Used 1 × Atum" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />);
    act(() => {
      vi.advanceTimersByTime(5999);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses while the pointer is over it and resumes with the time that was left', () => {
    const onDismiss = vi.fn();
    render(<UndoToast message="Deleted Leite" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />);
    const toast = screen.getByTestId('undo-toast');
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    fireEvent.pointerEnter(toast);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerLeave(toast);
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses while focus is inside it, so a keyboard user can reach Undo', () => {
    const onDismiss = vi.fn();
    render(<UndoToast message="Deleted Leite" actionLabel="Undo" onAction={() => undefined} onDismiss={onDismiss} />);
    const undo = screen.getByRole('button', { name: 'Undo' });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    act(() => {
      undo.focus();
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      undo.blur();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('runs the action and shows a tick on iOS, none on Material', () => {
    const onAction = vi.fn();
    const view = render(
      <UndoToast message="Used 1 × Atum" actionLabel="Undo" onAction={onAction} onDismiss={() => undefined} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Used 1 × Atum');
    expect(view.container.querySelector('.mp-toast__tick')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    view.unmount();

    setAppMode('md');
    const md = render(
      <UndoToast message="Used 1 × Atum" actionLabel="Undo" onAction={onAction} onDismiss={() => undefined} />,
    );
    expect(md.container.querySelector('.mp-toast--md')).not.toBeNull();
    expect(md.container.querySelector('.mp-toast__tick')).toBeNull();
  });

  it('is a plain notice without an action', () => {
    render(<UndoToast message="Could not undo." onDismiss={() => undefined} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a new key starts the 6 s again', () => {
    const onDismiss = vi.fn();
    const view = render(<UndoToast key="a" message="one" onDismiss={onDismiss} />);
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    view.rerender(<UndoToast key="b" message="two" onDismiss={onDismiss} />);
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Stepper', () => {
  const props = { label: 'Amount', decrementLabel: 'Fewer', incrementLabel: 'More' };

  it('stops at min and max and disables the button there', () => {
    const onChange = vi.fn();
    const view = render(<Stepper {...props} value={1} min={1} max={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Fewer' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(onChange).toHaveBeenCalledWith(2);
    view.rerender(<Stepper {...props} value={2} min={1} max={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'More' })).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Amount' })).toHaveTextContent('2');
  });

  it('shows a value outside the range clamped', () => {
    render(<Stepper {...props} value={9} min={1} max={3} onChange={() => undefined} />);
    expect(screen.getByRole('group', { name: 'Amount' })).toHaveTextContent('3');
  });
});
