// SPDX-License-Identifier: GPL-3.0-only
// The Services aggregate (docs/architecture.md 3.2, 10). Later tasks add one member per service.
import type { PlatformService } from './platform/types';
import type { ScannerService } from './scanner/types';

export interface Services {
  platform: PlatformService;
  scanner: ScannerService;
}

export type { Platform, PlatformService } from './platform/types';
export type { ScannerService, ScanSession } from './scanner/types';
