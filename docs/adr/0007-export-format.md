# ADR-0007: Export format

**Status:** accepted, 24 Nov 2026.

## Context
With no backend, export and import are the only way to back up or move to a new phone. The app also writes automatic snapshots (ADR-0002). People also want their inventory in a spreadsheet.

## Decision
- **One JSON format** (`myprepstock-backup`, `formatVersion` 1) for the user's backup export, the automatic snapshot and restore. It contains every row of every synced table, tombstones included, plus `schemaVersion`, `appVersion`, `exportedAt` and `deviceId`. Device-local tables (scan cache, pending lookups, reminders, change log, meta) are left out.
- A hand-written **JSON Schema** is published in the repo and used by the import validator. Files are accepted or rejected whole.
- Older files are lifted with the same row transforms as the database migrations; newer files are refused.
- **CSV** is a second export for spreadsheets: one row per batch, fixed English headers, UTF-8 with BOM. It can be imported, with defaults for missing columns.
- **Import previews first** (unchanged / new / conflicts per product) and changes nothing until confirmed. Conflicts follow one rule for the whole import: **Keep newest** (default, per-row last-writer-wins on `updatedAt`) or **Keep both** (adds the imported batch separately).
- Importing into a phone that already has data never changes household or settings; importing into an empty phone restores everything.

## Consequences
- One validator and one restore path serve export, snapshot and import.
- Tombstones and timestamps in the file make "keep newest" correct, and make the file a possible seed for a future sync.
- The file is readable JSON, unencrypted; where it goes is the user's choice through the share sheet.
- Matching across phones needs fallbacks (barcode, then name and category) because ids differ when the same product was created twice.
- "Keep both" can duplicate stock; the screen says so and it is not the default.
