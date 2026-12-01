// SPDX-License-Identifier: GPL-3.0-only
// SummaryChips: the answers given so far in the add flow (docs/architecture.md 9.5, artboards
// Add-2 … Add-6). Each chip is a button that jumps back to that one question; an item without
// `onSelect` is plain text (the barcode of a not-yet-named product). 44 px hit area, 32 px pill.
import type { ReactNode } from 'react';
import './SummaryChips.css';

export interface SummaryChipItem {
  id: string;
  label: string;
  onSelect?: () => void;
  /** The full name when the label alone does not say what the chip is (the checklist line). */
  a11y?: string;
  /** An icon before the label. */
  icon?: ReactNode;
  /** Tinted: the checklist line an add is for (add-essentials.md E 7.1). */
  tint?: boolean;
}

export function SummaryChips({ items, label }: { items: readonly SummaryChipItem[]; label: string }) {
  if (items.length === 0) return null;
  return (
    <div className="mp-chips" role="group" aria-label={label} data-testid="summary-chips">
      {items.map((item) =>
        item.onSelect ? (
          <button
            key={item.id}
            type="button"
            className={`mp-chips__chip${item.tint ? ' mp-chips__chip--tint' : ''}`}
            data-chip={item.id}
            aria-label={item.a11y}
            onClick={item.onSelect}
          >
            <span className="mp-chips__label">
              {item.icon}
              {item.label}
            </span>
          </button>
        ) : (
          <span key={item.id} className="mp-chips__plain" data-chip={item.id}>
            {item.label}
          </span>
        ),
      )}
    </div>
  );
}
