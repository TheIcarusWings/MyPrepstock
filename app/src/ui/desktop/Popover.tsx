// SPDX-License-Identifier: GPL-3.0-only
// A small menu anchored to its trigger (docs/design/desktop-web.md §4.2 rule 4, §4.6 rule 5: action
// sheets become popovers on desktop). Esc and a click outside close it; focus returns to the trigger.
import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react';

export function Popover({
  open,
  onClose,
  trigger,
  label,
  children,
  align = 'start',
  testId,
}: {
  open: boolean;
  onClose(): void;
  trigger: (props: { 'aria-expanded': boolean; 'aria-controls': string; ref: Ref<HTMLButtonElement> }) => ReactNode;
  label: string;
  children: ReactNode;
  align?: 'start' | 'end';
  testId?: string;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const first = panel.current?.querySelector<HTMLElement>('button, input, [tabindex]');
    first?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
      triggerRef.current?.focus();
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close.current();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  return (
    <span className="mp-pop-anchor">
      {trigger({ 'aria-expanded': open, 'aria-controls': id, ref: triggerRef })}
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label={label}
          className={`mp-desk-popover mp-desk-popover--${align}`}
          data-testid={testId}
        >
          {children}
        </div>
      )}
    </span>
  );
}
