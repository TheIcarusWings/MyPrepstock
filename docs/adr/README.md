# Architecture decision records

Short records of the decisions behind [`docs/architecture.md`](../architecture.md). Each has context, decision and consequences. A decision is changed by adding a new record that supersedes the old one, not by editing history.

| # | Decision | Status |
|---|---|---|
| [0001](0001-repository-layout.md) | Repository layout: `app/` and `site/` side by side | Accepted |
| [0002](0002-dexie-with-snapshot-file.md) | Dexie (IndexedDB) with an automatic snapshot file, not SQLite | Accepted |
| [0003](0003-wasm-barcode-scanner.md) | One WASM barcode scanner on every platform, not ML Kit plugins | Accepted; owner to confirm the `CLAUDE.md` wording |
| [0004](0004-ionic-react.md) | Ionic 8 with React | Accepted |
| [0005](0005-state-management.md) | The database is the store: Dexie live queries, no state library | Accepted |
| [0006](0006-notification-scheduling.md) | Plan everything, schedule the soonest 60, reconcile often | Accepted |
| [0007](0007-export-format.md) | One versioned JSON format for export, snapshot and restore; CSV for spreadsheets | Accepted |
| [0008](0008-stack-refinements.md) | Refinements to the confirmed stack (no deviations) | Accepted |
| [0009](0009-label-ocr.md) | Reading energy and net quantity from a label photo on the device: tesseract.js in the WebView, Apple Vision on iPhone | Accepted and implemented (27 Nov 2026) |
| [0010](0010-sync.md) | Syncing between devices: end-to-end encrypted, no account, over a relay we run | Accepted (27 Nov 2026) |
| [0011](0011-monetization.md) | Free local app; paid sync and family sharing (App Store, Stripe, Bitcoin) | Accepted |
| [0012](0012-self-hosted-packages.md) | Self-hosted packages for Umbrel, StartOS and Synology; no dependency on project servers | Accepted (1 Dec 2026) |
