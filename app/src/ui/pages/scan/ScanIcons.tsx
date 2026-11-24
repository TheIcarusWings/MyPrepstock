// SPDX-License-Identifier: GPL-3.0-only
// Icons used only by the Scan screen, drawn from the Scan artboards (24 px grid, 1.75 stroke).
// Decorative: the accessible name is on the control that holds the icon.
import type { ReactNode } from 'react';

export type ScanIconName = 'torch' | 'keyboard' | 'cloudOff' | 'cameraOff' | 'close';

const PATHS: Record<ScanIconName, ReactNode> = {
  torch: <path d="M13 3 5 14h6l-1 7 8-11h-6z" />,
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.1M9.5 10h.1M13 10h.1M16.5 10h.1M7 14h10" />
    </>
  ),
  cloudOff: (
    <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 9 6.8M12.5 6A6 6 0 0 1 18 10a4 4 0 0 1 2.5 6.5M17 18H7M3 3l18 18" />
  ),
  cameraOff: (
    <>
      <path d="M9.5 6.5 10.5 5h4l1.5 2h3a1.5 1.5 0 0 1 1.5 1.5v8M18 19H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 7h1M3 3l18 18" />
      <path d="M9.8 10.8a3.2 3.2 0 0 0 4.4 4.4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

export function ScanIcon({ name, size = 24 }: { name: ScanIconName; size?: number }) {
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

/** The viewfinder corners of the artboard (310 x 190 on iOS, 320 x 200 on Android). */
export function ViewfinderCorners() {
  return (
    <svg
      className="mp-scan__corners"
      viewBox="0 0 310 190"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 34V14A12 12 0 0 1 14 2h20M276 2h20a12 12 0 0 1 12 12v20M308 156v20a12 12 0 0 1-12 12h-20M34 188H14A12 12 0 0 1 2 176v-20" />
    </svg>
  );
}
