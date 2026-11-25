// SPDX-License-Identifier: GPL-3.0-only
// Android back button (docs/architecture.md 10.8 rule 7, 19 T20). The press goes, in order, to:
//   1. the top sheet or dialog: closes it. App sheets register their own handler while open
//      (`useBackClose`), which runs before older handlers; Ionic overlays (ion-modal,
//      ion-action-sheet …) are closed by the shell's handler below;
//   2. the add flow (its own handler): the previous step, or leaving the flow from its first step;
//   3. the shell (this file): back in the navigation history (sub-pages, then the tabs visited);
//      with no history left, to the Dashboard; from the Dashboard root (or Welcome), the press is
//      not handled and the platform minimises the app.
// Ionic's own hardware-back handling is switched off (main.tsx) so that one press does one thing.
import { ROUTES } from '../../../routes';

export type BackAction =
  /** An Ionic overlay was open: it is dismissed. */
  | 'closeOverlay'
  /** Back in the navigation history (a sub-page, the Kit review, an onboarding step, a tab). */
  | 'goBack'
  /** No history left on another page: the Dashboard tab. */
  | 'toDashboard'
  /** Not handled: the platform minimises the app (Dashboard root, Welcome). */
  | 'exit';

/** The tab roots (documentation and tests: the table in back.test.ts). */
export const TAB_ROOTS: readonly string[] = [
  ROUTES.dashboard,
  ROUTES.inventory,
  ROUTES.scanTab,
  ROUTES.expiring,
  ROUTES.settings,
];

export interface BackContext {
  /** An Ionic overlay (modal, action sheet, alert, popover) is presented. */
  overlayOpen: boolean;
  /** The current route's path name. */
  path: string;
  /** The router has a previous page to go back to. */
  canGoBack: boolean;
}

/** What the shell does with a back press that no sheet or flow handler consumed. */
export function decideBack({ overlayOpen, path, canGoBack }: BackContext): BackAction {
  if (overlayOpen) return 'closeOverlay';
  if (path === ROUTES.dashboard || path === ROUTES.welcome) return 'exit';
  // Another tab root goes back through the tabs visited, and to the Dashboard when there are none;
  // a sub-page, a modal page or an onboarding step goes back, or (opened from a notification, with
  // no history) to the Dashboard, which leads to Welcome before onboarding is completed (AppShell).
  return canGoBack ? 'goBack' : 'toDashboard';
}

const IONIC_OVERLAYS = 'ion-modal, ion-action-sheet, ion-alert, ion-popover, ion-picker';

interface DismissibleOverlay extends HTMLElement {
  dismiss(data?: unknown, role?: string): Promise<boolean>;
}

/** The top presented Ionic overlay, if any (Ionic marks hidden ones with `overlay-hidden`). */
export function topIonicOverlay(root: ParentNode = document): DismissibleOverlay | null {
  const open = Array.from(root.querySelectorAll<HTMLElement>(IONIC_OVERLAYS)).filter(
    (el) => !el.classList.contains('overlay-hidden') && typeof (el as Partial<DismissibleOverlay>).dismiss === 'function',
  );
  return (open[open.length - 1] as DismissibleOverlay | undefined) ?? null;
}
