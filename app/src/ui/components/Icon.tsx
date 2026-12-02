// SPDX-License-Identifier: GPL-3.0-only
// The app's own small icon set: inline SVG, 24 px grid, 1.75 stroke like the design kit.
// Not Ionicons: its <ion-icon> fetches SVG over `connect-src`, which the CSP of section 15.2 forbids.
import type { ReactNode } from 'react';

export type IconName =
  | 'dashboard'
  | 'inventory'
  | 'scan'
  | 'expiring'
  | 'settings'
  | 'water'
  | 'tank'
  | 'can'
  | 'bucket'
  | 'firstAid'
  | 'battery'
  | 'light'
  | 'radio'
  | 'flame'
  | 'filter'
  | 'clipboard'
  | 'paw'
  | 'toolbox'
  | 'bag'
  | 'house'
  | 'car'
  | 'weight'
  | 'moveIn'
  | 'pencil'
  | 'cart'
  | 'share'
  | 'plus'
  | 'print'
  | 'copy'
  | 'sun'
  | 'more';

const PATHS: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  inventory: (
    <>
      <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z" />
      <path d="M3 7.5 12 12l9-4.5M12 12v9" />
    </>
  ),
  scan: (
    <>
      <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" />
      <path d="M8 8v8M12 8v8M16 8v8" />
    </>
  ),
  expiring: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  water: <path d="M12 3c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 9.5 9 7 12 3z" />,
  tank: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </>
  ),
  can: (
    <>
      <path d="M6 5c0-1.1 2.7-2 6-2s6 .9 6 2-2.7 2-6 2-6-.9-6-2z" />
      <path d="M6 5v14c0 1.1 2.7 2 6 2s6-.9 6-2V5" />
    </>
  ),
  bucket: (
    <>
      <path d="M5 8h14l-1.5 12h-11z" />
      <path d="M4 8c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z" />
    </>
  ),
  firstAid: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M12 10.5v6M9 13.5h6" />
    </>
  ),
  battery: (
    <>
      <rect x="3" y="8" width="16" height="9" rx="2" />
      <path d="M21 11v3M7 11v3M11 11v3" />
    </>
  ),
  light: (
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
  ),
  radio: (
    <>
      <rect x="3" y="8" width="18" height="12" rx="2" />
      <path d="M7 8l10-4M15 13h3M15 16h3" />
      <circle cx="10" cy="14" r="2" />
    </>
  ),
  flame: <path d="M12 3s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 1-5 1-8z" />,
  filter: <path d="M4 5h16l-6 8v6l-4-2v-4z" />,
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4h6v3H9zM8.5 12l1.5 1.5 3-3M8.5 17h7" />
    </>
  ),
  paw: (
    <>
      <circle cx="6.5" cy="10" r="1.8" />
      <circle cx="10" cy="6" r="1.8" />
      <circle cx="14" cy="6" r="1.8" />
      <circle cx="17.5" cy="10" r="1.8" />
      <path d="M12 11c-3 0-5.5 3-5.5 5.5 0 1.7 1.5 2.5 3 2.5 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c1.5 0 3-.8 3-2.5C17.5 14 15 11 12 11z" />
    </>
  ),
  toolbox: (
    <>
      <rect x="3" y="8" width="18" height="12" rx="2" />
      <path d="M9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" />
    </>
  ),
  // The canvas bag glyph (row "Home and go-bag"): the go-bag icon everywhere (docs/design/go-bag.md G 8).
  bag: (
    <>
      <path d="M9 6V5a3 3 0 0 1 6 0v1M9 21v-5h6v5M5 12h14" />
      <rect x="5" y="6" width="14" height="15" rx="3.5" />
    </>
  ),
  house: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  car: (
    <path d="M5 11l1.6-4.2a2 2 0 0 1 1.9-1.3h7a2 2 0 0 1 1.9 1.3L19 11M4 17v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M4 17h16M6.5 17v2M17.5 17v2M7.5 14h.1M16.5 14h.1" />
  ),
  weight: <path d="M9.5 7a2.5 2.5 0 1 1 5 0M7 7h10l2.5 13h-15z" />,
  moveIn: <path d="M5 12h14M13 6l6 6-6 6" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />,
  // The shopping list (artboards 129 to 145).
  cart: (
    <>
      <path d="M3 4h2.5l2.2 10.5h10.2L20 7H7" />
      <circle cx="9.5" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </>
  ),
  share: <path d="M12 15V4M8 8l4-4 4 4M6 12v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  print: <path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="18.5" cy="12" r="1.3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>
  ),
};

export interface IconProps {
  name: IconName;
  /** Pixel size of the square icon. Default 24. */
  size?: number;
  className?: string;
}

/** Decorative by default (`aria-hidden`): put the accessible name on the control that holds it. */
export function Icon({ name, size = 24, className }: IconProps) {
  return (
    <svg
      className={className}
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
      data-icon={name}
    >
      {PATHS[name]}
    </svg>
  );
}
