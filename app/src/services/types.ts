// SPDX-License-Identifier: GPL-3.0-only
// The Services aggregate (docs/architecture.md 3.2, 10). Later tasks add one member per service.
import type { PlatformService } from './platform/types';

export interface Services {
  platform: PlatformService;
}

export type { Platform, PlatformService } from './platform/types';
