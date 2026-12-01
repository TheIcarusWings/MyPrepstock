// SPDX-License-Identifier: GPL-3.0-only
// The "more" menu of a checklist line (docs/design/add-essentials.md E 5.4): Add a new one, Scan its
// barcode, Link an item I have, Show what counts; and the add flow's "Don't link to the checklist".
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { Sheet } from './Sheet';

export interface MoreAction {
  id: string;
  label: string;
  run: () => void;
}

export function MoreMenu({
  title,
  actions,
  cancelLabel,
  onClose,
}: {
  title: string;
  actions: readonly MoreAction[];
  cancelLabel: string;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} testId="es-menu" onClose={onClose}>
      <div className="mp-es-list" role="menu" aria-label={title}>
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            role="menuitem"
            data-testid={`es-menu-${a.id}`}
            onClick={() => {
              onClose();
              a.run();
            }}
          >
            {a.label}
          </button>
        ))}
      </div>
      <button type="button" className="mp-es-btn mp-es-btn--text" onClick={onClose}>
        {cancelLabel}
      </button>
    </Sheet>
  );
}
