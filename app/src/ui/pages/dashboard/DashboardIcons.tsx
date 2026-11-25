// SPDX-License-Identifier: GPL-3.0-only
// Glyphs used only by the Dashboard, drawn from the Dashboard artboards (24 px grid, 1.75 stroke).
// Decorative: the accessible name is on the control that holds the icon.
import type { ReactNode } from 'react';

export type DashboardIconName =
  | 'chevron'
  | 'plus'
  | 'check'
  | 'warning'
  | 'xCircle'
  | 'info'
  | 'checklist'
  | 'close'
  | 'bell';

const PATHS: Record<DashboardIconName, ReactNode> = {
  chevron: <path d="m9 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  warning: <path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.1" />,
  xCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.1" />
    </>
  ),
  checklist: <path d="m4 7 1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7.5h9M11 13.5h9M11 19.5h9" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />,
};

export function DashboardIcon({ name, size = 18 }: { name: DashboardIconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
