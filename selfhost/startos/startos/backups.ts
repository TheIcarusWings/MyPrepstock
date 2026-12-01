// SPDX-License-Identifier: GPL-3.0-only
import { sdk } from './sdk'

// The server stores nothing: every household's data lives in each browser (IndexedDB), and
// people back it up from the app itself. There is no volume, so there is nothing to back up.
export const { createBackup, restoreInit } = sdk.setupBackups([])
