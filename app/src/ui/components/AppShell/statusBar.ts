// SPDX-License-Identifier: GPL-3.0-only
// The Scan screen keeps a light-text status bar in both themes (ui/theme/statusBar.ts).
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ROUTES } from '../../../routes';
import { setScanStatusBar } from '../../theme/statusBar';

export function isScanPath(path: string): boolean {
  return path === ROUTES.scanTab || path === ROUTES.scanFull;
}

/** Follows the route: Scan (tab or full-screen page) on, anything else off. */
export function ScanStatusBar(): null {
  const { pathname } = useLocation();
  const scan = isScanPath(pathname);
  useEffect(() => setScanStatusBar(scan), [scan]);
  useEffect(() => () => setScanStatusBar(false), []);
  return null;
}
