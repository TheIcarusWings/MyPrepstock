// SPDX-License-Identifier: GPL-3.0-only
// The few glyphs of the item detail artboards (24 px grid, 1.75 stroke like the kit).
import type { ReactNode } from 'react';

const PATHS = {
  back: <path d="m15 6-6 6 6 6" />,
  arrowBack: <path d="M19 12H5M12 5l-7 7 7 7" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pin: (
    <>
      <path d="M12 21s7-6.1 7-11.5a7 7 0 0 0-14 0C5 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  droplet: <path d="M12 3c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 9.5 9 7 12 3z" />,
  barcode: <path d="M4 6v12M7.5 6v12M10 6v12M13.5 6v12M16 6v12M20 6v12" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
} satisfies Record<string, ReactNode>;

export type ItemIconName = keyof typeof PATHS;

export function ItemIcon({ name, size = 16 }: { name: ItemIconName; size?: number }) {
  return (
    <svg
      className="mp-item__icon"
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
    >
      {PATHS[name]}
    </svg>
  );
}
