// SPDX-License-Identifier: GPL-3.0-only
// The Services aggregate (docs/architecture.md 3.2, 10). Later tasks add one member per service.
//
// Two phases (docs/architecture.md 11.4, 18.1):
//   - `BaseServices` exist before the database opens (main.tsx): platform and scanner. They carry no
//     data-layer code, so the initial JS stays small.
//   - `Services` are complete once the start-up gate has opened the database (`startServices`, a
//     lazy chunk): repositories, backup, the Open Food Facts client and its queue.
// ui/ may import this file (types only).
import type { Clock } from '../data/clock';
import type {
  batchesRepository,
  categoriesRepository,
  householdRepository,
  kitReviewsRepository,
  labelCorrectionsRepository,
  locationsRepository,
  petsRepository,
  productsRepository,
  settingsRepository,
  stockEventsRepository,
} from '../data/repositories';
import type { BackupService } from './backup/types';
import type { NotificationScheduler } from './notifications/types';
import type { ExportImportService } from './exportImport/types';
import type { LabelCamera, LabelReaderService } from './labelReader/types';
import type { LookupQueue, OffClient } from './off/types';
import type { PdfService } from './pdf/types';
import type { PurchasesService } from './purchases/types';
import type { PlatformService } from './platform/types';
import type { ScannerService } from './scanner/types';

/** Repositories of the synced stores (docs/architecture.md 3.3). Every write goes through data/write. */
export interface Repositories {
  household: typeof householdRepository;
  settings: typeof settingsRepository;
  pets: typeof petsRepository;
  categories: typeof categoriesRepository;
  locations: typeof locationsRepository;
  products: typeof productsRepository;
  batches: typeof batchesRepository;
  stockEvents: typeof stockEventsRepository;
  kitReviews: typeof kitReviewsRepository;
  /** Per-barcode label corrections (docs/design/label-check.md §5.2). */
  labelCorrections: typeof labelCorrectionsRepository;
}

export interface BaseServices {
  platform: PlatformService;
  scanner: ScannerService;
}

export interface Services extends BaseServices {
  /** The data layer's clock: `today()` is the device's local date (tests inject a fake one). */
  clock: Clock;
  repositories: Repositories;
  backup: BackupService;
  exportImport: ExportImportService;
  off: OffClient;
  lookupQueue: LookupQueue;
  notifications: NotificationScheduler;
  pdf: PdfService;
  /** The iOS tip jar (§10.7); `available: false` elsewhere. */
  purchases: PurchasesService;
  /** "Read from label" (ADR-0009): Apple Vision on iPhone, tesseract.js elsewhere; lazy. */
  labelReader: LabelReaderService;
  /** The still camera of "Read from label"; lazy. */
  labelCamera: LabelCamera;
}

export type { Clock } from '../data/clock';
export type { Platform, PlatformService } from './platform/types';
export type { ScannerService, ScanSession } from './scanner/types';
export type { BackupService, RestorableSnapshot } from './backup/types';
export type {
  ExportImportService,
  ImportError,
  ImportErrorDetail,
  ImportOutcome,
  PickedFile,
  PreviewResult,
} from './exportImport/types';
export type { LookupQueue, OffClient } from './off/types';
export type { NotificationScheduler } from './notifications/types';
export type { LabelReaderService } from './labelReader/types';
export type { LabelCamera, CameraSession } from './labelReader/types';
export type { PdfService } from './pdf/types';
export type {
  LoadProductsResult,
  PurchaseOutcome,
  PurchasesService,
  TipId,
  TipProduct,
} from './purchases/types';
