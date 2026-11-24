// SPDX-License-Identifier: GPL-3.0-only
// Icons of the Expiring screen: 24 px grid, 1.75 stroke, paths from the Expiring artboard.
import type { ReactNode } from 'react';

export type ExpIconName = 'check' | 'replace' | 'more' | 'bell' | 'drop' | 'donate' | 'snooze';

const PATHS: Record<ExpIconName, ReactNode> = {
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  replace: <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />,
  drop: <path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11z" />,
  donate: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  snooze: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
};

export function ExpIcon({ name, size = 22 }: { name: ExpIconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="mp-exp-icon"
    >
      {PATHS[name]}
    </svg>
  );
}
