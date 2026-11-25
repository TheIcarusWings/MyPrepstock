// SPDX-License-Identifier: GPL-3.0-only
// The file picker for an import: a hidden `<input type="file">`, which every WebView and the PWA
// provide (no native plugin, so no Google dependency). It accepts `.json` and `.csv`. It must be
// opened synchronously from the tap, which is why it is not behind a dynamic import.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { MAX_IMPORT_BYTES, type PickedFile } from './types';

export const PICKER_ACCEPT = '.json,.csv,application/json,text/csv';

export function pickFile(): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = PICKER_ACCEPT;
    input.hidden = true;
    input.setAttribute('data-testid', 'import-file-input');
    const done = (value: PickedFile | null) => {
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      if (file.size > MAX_IMPORT_BYTES) return done({ name: file.name, text: '', size: file.size });
      file.text().then(
        (text) => done({ name: file.name, text, size: file.size }),
        () => done({ name: file.name, text: '', size: file.size }),
      );
    });
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}
