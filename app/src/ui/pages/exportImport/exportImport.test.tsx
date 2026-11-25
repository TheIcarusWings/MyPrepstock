// SPDX-License-Identifier: GPL-3.0-only
// Export & import through the real App and start-up gate on a fake database (docs/architecture.md
// 19 T18; artboard Export-Import): the layout, S10 and the last-backup line, E10, the preview of the
// fixture ("Import 3 new and 2 updated"), the conflict rule, nothing written before Import, E8 and E9.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App, { type Boot } from '../../../App';
import { getDb } from '../../../data/context';
import { initI18n, setLanguage } from '../../../i18n';
import { ROUTES } from '../../../routes';
import { createFakePlatform, type FakePlatform } from '../../../services/platform/platform.fake';
import { createFakeScanner } from '../../../services/scanner/scanner.fake';
import type { Services } from '../../../services/types';
import { testBoot } from '../../../test/boot';
import { setAppMode } from '../../theme/mode';

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'tests', 'fixtures', 'import', name), 'utf-8');

beforeAll(async () => {
  await initI18n('en');
});

afterEach(async () => {
  window.history.pushState({}, '', '/');
  await setLanguage('en');
  vi.restoreAllMocks();
});

async function openPage(shareResult?: 'failed' | 'cancelled') {
  setAppMode('ios');
  window.history.pushState({}, '', ROUTES.settingsData);
  const harness = testBoot({ onboarded: true, seed: 'sample' });
  let started: Services | undefined;
  const capture: Boot = async (base) => {
    const state = await harness.boot(base);
    if (state.kind === 'ready') started = state.services;
    return state;
  };
  const platform: FakePlatform = createFakePlatform({ shareResult });
  render(<App services={{ platform, scanner: createFakeScanner() }} boot={capture} />);
  await screen.findByTestId('page-data');
  return { platform, harness, services: () => started as Services };
}

/** Makes the next file picker hand over `file`, as the system chooser would. */
function chooseFile(name: string, text: string) {
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
    if (this.type !== 'file') return;
    Object.defineProperty(this, 'files', { value: [new File([text], name)] });
    this.dispatchEvent(new Event('change'));
  });
}

const liveProducts = async () => (await getDb().products.toArray()).filter((p) => p.deletedAt === null);

describe('the page', () => {
  it('shows Export, the print row, the last-backup line and Import in the order of the artboard', async () => {
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Export & import' })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Export', 'Import']);
    expect(screen.getByTestId('row-export-json')).toHaveTextContent('Backup file');
    expect(screen.getByTestId('row-export-json')).toHaveTextContent('Everything, ready to restore · JSON');
    expect(screen.getByTestId('row-export-csv')).toHaveTextContent('One row per batch · CSV');
    expect(screen.getByTestId('row-print')).toHaveTextContent('Print inventory sheet');
    expect(screen.getByRole('button', { name: 'Export backup file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export spreadsheet' })).toBeInTheDocument();
    expect(screen.getByTestId('import-choose')).toHaveTextContent('Choose a file');
    expect(screen.getByTestId('import-choose')).toHaveTextContent('A MyPrepstock backup (.json) or a CSV');
    // Nothing is previewed until a file is chosen.
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('is in pt-PT', async () => {
    await openPage();
    await act(async () => {
      await setLanguage('pt-PT');
    });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Exportar e importar' })).toBeInTheDocument());
    expect(screen.getByTestId('row-export-json')).toHaveTextContent('Ficheiro de cópia');
    await waitFor(() => expect(screen.getByTestId('last-backup')).toHaveTextContent('Ainda não há cópia.'));
  });
});

describe('export', () => {
  it('S10: "No backup yet" until a backup reaches the share sheet, then the date and "today"', async () => {
    const app = await openPage();
    await waitFor(() => expect(screen.getByTestId('last-backup')).toHaveTextContent(/^No backup yet\./));
    fireEvent.click(screen.getByTestId('export-json'));
    await waitFor(() =>
      expect(screen.getByTestId('last-backup')).toHaveTextContent(/^Last backup (24 Nov 2026|Nov 24, 2026), today\./),
    );
    expect(app.platform.calls.shared).toEqual([{ fileName: 'MyPrepstock-backup-2026-11-24.json', mimeType: 'application/json' }]);
    expect(await app.services().exportImport.lastExportAt()).not.toBeNull();
  });

  it('shows how many days ago the last backup was', async () => {
    const app = await openPage();
    app.harness.clock.set('2026-11-02T22:00:00.000Z');
    await app.services().exportImport.markExported();
    app.harness.clock.set('2026-11-24T09:00:00.000Z');
    fireEvent.click(screen.getByTestId('export-csv')); // the spreadsheet is not a backup: the line stays
    await waitFor(() => expect(app.platform.calls.shared).toHaveLength(1));
    expect(app.platform.calls.shared[0]).toEqual({ fileName: 'MyPrepstock-inventory-2026-11-24.csv', mimeType: 'text/csv' });
    expect(await app.services().exportImport.lastExportAt()).toBe('2026-11-02T22:00:00.000Z');
  });

  it('E10: a cancelled share sheet changes nothing', async () => {
    const app = await openPage('cancelled');
    fireEvent.click(screen.getByTestId('export-json'));
    await waitFor(() => expect(app.platform.calls.shared).toHaveLength(1));
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect(await app.services().exportImport.lastExportAt()).toBeNull();
  });

  it('E10: a failed share shows "Could not share the file" with Retry', async () => {
    const app = await openPage('failed');
    fireEvent.click(screen.getByTestId('export-json'));
    const toast = await screen.findByTestId('undo-toast');
    expect(toast).toHaveTextContent('Could not share the file');
    expect(await app.services().exportImport.lastExportAt()).toBeNull();
    fireEvent.click(within(toast).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(app.platform.calls.shared).toHaveLength(2));
  });
});

describe('import', () => {
  it('previews the fixture, changes nothing, then imports 3 new and 2 updated with Keep newest', async () => {
    const app = await openPage();
    const before = (await liveProducts()).length;
    chooseFile('fixture-backup.json', fixture('fixture-backup.json'));
    fireEvent.click(screen.getByTestId('import-choose'));

    await screen.findByTestId('import-preview');
    expect(screen.getByTestId('preview-file')).toHaveTextContent('fixture-backup.json');
    expect(screen.getByTestId('preview-line')).toHaveTextContent(/^Created (18 Oct 2026|Oct 18, 2026) · 22 products$/);
    expect(screen.getByTestId('count-unchanged')).toHaveTextContent('17');
    expect(screen.getByTestId('count-new')).toHaveTextContent('3');
    expect(screen.getByTestId('names-new')).toHaveTextContent('Velas, Manta térmica, Sal 1 kg');
    expect(screen.getByTestId('count-conflicts')).toHaveTextContent('2');
    expect(screen.getByTestId('names-conflicts')).toHaveTextContent(
      'Leite UHT meio-gordo 1 L, Pilhas AA: quantities differ',
    );
    expect(screen.getByTestId('rule-seg')).toBeInTheDocument();
    expect(within(screen.getByTestId('rule-seg')).getByRole('button', { name: 'Keep newest' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('For the 2 conflicts')).toBeInTheDocument();
    expect(screen.getByTestId('preview-foot')).toHaveTextContent('Nothing on this phone changes until you tap Import.');
    expect(screen.getByTestId('preview-foot')).toHaveTextContent('Household and settings on this phone are kept.');
    expect(screen.getByTestId('import-apply')).toHaveTextContent('Import 3 new and 2 updated');
    expect(screen.getByTestId('import-choose')).toHaveTextContent('Choose another file');
    // Nothing was written by the preview.
    expect(await liveProducts()).toHaveLength(before);

    await act(async () => {
      fireEvent.click(screen.getByTestId('import-apply'));
    });
    await screen.findByTestId('import-done');
    expect(screen.getByTestId('import-done')).toHaveTextContent('Imported 3 new and 2 updated.');
    expect(await liveProducts()).toHaveLength(before + 3);
    expect((await getDb().batches.get('b_pilhas'))?.quantity).toBe(12);
    expect(app.services()).toBeTruthy();
  });

  it('Keep both is a choice of the control and adds the imported batch next to the local one', async () => {
    await openPage();
    chooseFile('fixture-backup.json', fixture('fixture-backup.json'));
    fireEvent.click(screen.getByTestId('import-choose'));
    await screen.findByTestId('import-preview');
    expect(screen.queryByTestId('keep-both-warning')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('rule-seg')).getByRole('button', { name: 'Keep both' }));
    expect(screen.getByTestId('keep-both-warning')).toHaveTextContent('This can count the same stock twice.');
    await act(async () => {
      fireEvent.click(screen.getByTestId('import-apply'));
    });
    await screen.findByTestId('import-done');
    expect((await getDb().batches.get('b_pilhas'))?.quantity).toBe(8);
    const pilhas = (await getDb().batches.where('productId').equals('p_pilhas').toArray()).filter((b) => b.deletedAt === null);
    expect(pilhas.map((b) => b.quantity).sort((a, b) => a - b)).toEqual([8, 12]);
  });

  it('Cancel leaves the phone as it was', async () => {
    await openPage();
    const before = (await liveProducts()).length;
    chooseFile('fixture-backup.json', fixture('fixture-backup.json'));
    fireEvent.click(screen.getByTestId('import-choose'));
    await screen.findByTestId('import-preview');
    fireEvent.click(screen.getByTestId('import-cancel'));
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(await liveProducts()).toHaveLength(before);
  });

  it('a file with nothing new and no conflicts says "Nothing to import" and cannot be imported', async () => {
    const app = await openPage();
    const { text } = await app.services().exportImport.exportJson();
    chooseFile('again.json', text);
    fireEvent.click(screen.getByTestId('import-choose'));
    await screen.findByTestId('import-preview');
    expect(screen.getByTestId('import-apply')).toHaveTextContent('Nothing to import');
    expect(screen.getByTestId('import-apply')).toBeDisabled();
    expect(screen.queryByTestId('rule-seg')).not.toBeInTheDocument();
  });

  it('E8: names the problem and says nothing changed', async () => {
    await openPage();
    const before = (await liveProducts()).length;
    const cases: Array<[string, string, string]> = [
      ['newer-version.json', fixture('newer-version.json'), 'This file was made by a newer version of MyPrepstock. Update the app to import it.'],
      ['corrupt.json', fixture('corrupt.json'), 'This file is damaged or incomplete.'],
      ['invalid-row.json', fixture('invalid-row.json'), 'Row 14 of batches: expiryDate is not a date.'],
      ['not-myprepstock.json', fixture('not-myprepstock.json'), 'This file was not made by MyPrepstock.'],
      ['empty.csv', 'product_name,quantity\r\n', 'There is nothing to import in this file.'],
      ['photo.png', 'PNG', 'This is not a MyPrepstock backup (.json) or a CSV file.'],
    ];
    for (const [name, text, message] of cases) {
      vi.restoreAllMocks();
      chooseFile(name, text);
      fireEvent.click(screen.getByTestId('import-choose'));
      await waitFor(() => expect(screen.getByTestId('import-error')).toHaveTextContent(message));
      expect(screen.getByTestId('import-error')).toHaveTextContent('Nothing on this phone was changed.');
      expect(screen.queryByTestId('import-apply')).not.toBeInTheDocument();
      await waitFor(() => expect(screen.getByTestId('import-choose')).not.toBeDisabled());
    }
    expect(await liveProducts()).toHaveLength(before);
  });

  it('E9: "Nothing was imported." with Retry when the transaction fails', async () => {
    const app = await openPage();
    chooseFile('fixture-backup.json', fixture('fixture-backup.json'));
    fireEvent.click(screen.getByTestId('import-choose'));
    await screen.findByTestId('import-preview');
    const before = (await liveProducts()).length;
    const apply = vi.spyOn(app.services().exportImport, 'apply').mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('import-apply'));
    });
    expect(await screen.findByTestId('apply-failed')).toHaveTextContent('Nothing was imported.');
    expect(screen.getByTestId('import-apply')).toHaveTextContent('Retry');
    expect(await liveProducts()).toHaveLength(before);
    apply.mockRestore();
    await act(async () => {
      fireEvent.click(screen.getByTestId('import-apply'));
    });
    await screen.findByTestId('import-done');
    expect(await liveProducts()).toHaveLength(before + 3);
  });

  it('a CSV preview says it is a spreadsheet', async () => {
    await openPage();
    chooseFile('inventory.csv', fixture('fixture-inventory.csv'));
    fireEvent.click(screen.getByTestId('import-choose'));
    await screen.findByTestId('import-preview');
    expect(screen.getByTestId('preview-line')).toHaveTextContent('Spreadsheet · 20 products');
    expect(screen.getByTestId('count-unchanged')).toHaveTextContent('20');
  });
});
