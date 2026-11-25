// SPDX-License-Identifier: GPL-3.0-only
// The row glyphs of the Settings artboards (Settings, Settings-Android), copied as they are drawn:
// 24 px grid, stroke style from onboarding.css. Inline SVG: no icon font, no network (CSP, §15.2).
import type { ReactNode } from 'react';

export type SettingsIconName =
  | 'household'
  | 'days'
  | 'needs'
  | 'categories'
  | 'locations'
  | 'country'
  | 'language'
  | 'units'
  | 'appearance'
  | 'reminders'
  | 'battery'
  | 'export'
  | 'print'
  | 'lock'
  | 'support'
  | 'external'
  | 'edit'
  | 'trash'
  | 'file'
  | 'sheet'
  | 'import'
  | 'warn';

const PATHS: Record<SettingsIconName, ReactNode> = {
  household: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 14.5a5 5 0 0 1 4.5 5" />
      <circle cx="17.5" cy="9" r="2.5" />
    </>
  ),
  days: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  needs: <path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11z" />,
  categories: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  locations: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  country: (
    <path d="m4 7 1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7.5h9M11 13.5h9M11 19.5h9" />
  ),
  language: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
    </>
  ),
  units: (
    <>
      <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
      <path d="M6.5 8v3M10 8v4M13.5 8v3M17 8v4" />
    </>
  ),
  appearance: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M12 7a5 5 0 0 1 0 10" />
    </>
  ),
  reminders: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />,
  battery: (
    <>
      <rect x="3" y="8" width="16" height="8" rx="2" />
      <path d="M22 11v2M7 11v2M10 11v2" />
    </>
  ),
  export: (
    <path d="M12 15V3M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  ),
  print: (
    <>
      <path d="M7 8V3h10v5M7 14h10v7H7z" />
      <rect x="3" y="8" width="18" height="9" rx="2" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  support: (
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  ),
  edit: <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14.5 7.5l3 3" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6" />,
  file: <path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4" />,
  sheet: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15" />
    </>
  ),
  import: <path d="M12 4v11M8 11l4 4 4-4M5 20h14" />,
  warn: <path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.1" />,
  external: (
    <path d="M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5" />
  ),
};

export function SettingsIcon({ name, size = 18 }: { name: SettingsIconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      {PATHS[name]}
    </svg>
  );
}
