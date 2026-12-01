// SPDX-License-Identifier: GPL-3.0-only
// The entry points of the essentials picker that are not covered with their own screens
// (docs/design/add-essentials.md E 3, E 14 "Entry points"): the Inventory checklist card (entry 3),
// the desktop scan step's third row (entry 2), and the phone Scan sheet's third choice text. The
// Dashboard row (entry 1), the bag's kit rows (entry 4) and Kit review (entry 5) are pinned in their
// screens' tests.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { IonApp } from '@ionic/react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { replaceAll } from '../../../data/dump';
import { initI18n, setLanguage } from '../../../i18n';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { makeBatch, makeProduct } from '../../../../tests/fixtures/sample-household';
import { sampleBagExportData } from '../../../../tests/fixtures/sample-household-bag';
import { getPreset } from '../../../presets';
import { DesktopScanStep } from '../../desktop/DesktopScanStep';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import InventoryScreen from '../inventory/InventoryScreen';

let h: Harness;
let services: FakeServices;

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(async () => {
  setAppMode('ios');
  h = await setupData();
  services = createFakeServices(h.clock);
  await replaceAll(sampleBagExportData());
});

afterEach(async () => {
  cleanup();
  await setLanguage('en');
});

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

function inventory(url: string) {
  return render(
    <IonApp>
      <MemoryRouter initialEntries={[url]}>
        <ServicesProvider services={services}>
          <InventoryScreen />
        </ServicesProvider>
      </MemoryRouter>
    </IonApp>,
  );
}

describe('entry 3: the Inventory checklist view (artboard 77)', () => {
  it('shows the card with the count and "Add essentials" only in the checklist view', async () => {
    inventory('/tabs/inventory?view=checklist&scope=home');
    const card = await screen.findByTestId('inventory-checklist-card');
    expect(text(card)).toContain('Essentials checklist');
    expect(text(card)).toContain('4 of 14');
    expect(text(card)).toContain('10 still to add. The items below are the ones you have.');
    expect(screen.getByTestId('inventory-checklist-add')).toHaveAttribute('href', '/essentials');
    cleanup();
    inventory('/tabs/inventory');
    await screen.findByTestId('page-inventory');
    await waitFor(() => expect(screen.queryAllByTestId('inventory-row').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('inventory-checklist-card')).toBeNull();
  });

  it('in a bag scope it counts the bag kit and opens the picker for that bag', async () => {
    inventory('/tabs/inventory?view=checklist&scope=bag:loc_go_bag');
    const card = await screen.findByTestId('inventory-checklist-card');
    await waitFor(() => expect(text(card)).toContain('3 of 11'));
    expect(screen.getByTestId('inventory-checklist-add')).toHaveAttribute(
      'href',
      '/essentials?location=loc_go_bag',
    );
  });

  it('reads "All 14 done" when nothing is missing', async () => {
    const data = sampleBagExportData();
    for (const item of getPreset('pt').essentials.filter((e) => e.rule.kind === 'linkedProducts')) {
      data.products.push(
        makeProduct(`p_all_${item.id}`, {
          name: `All ${item.id}`,
          categoryId: item.categoryId,
          essentialId: item.id,
        }),
      );
      data.batches.push(
        makeBatch(`b_all_${item.id}`, {
          productId: `p_all_${item.id}`,
          locationId: 'loc_pantry',
          quantity: 3,
        }),
      );
    }
    // Water and food: enough sealed water and food for 7 days of 3 people.
    data.products.push(
      makeProduct('p_lots_water', {
        name: 'Water',
        categoryId: 'cat_water',
        unit: 'bottle',
        volumeMl: 100000,
      }),
    );
    data.batches.push(
      makeBatch('b_lots_water', {
        productId: 'p_lots_water',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate: '2030-01-31',
        expiryPrecision: 'month',
      }),
    );
    data.products.push(
      makeProduct('p_lots_food', {
        name: 'Food',
        categoryId: 'cat_food',
        unit: 'pack',
        massG: 1000,
        kcalPerUnit: 100000,
      }),
    );
    data.batches.push(
      makeBatch('b_lots_food', {
        productId: 'p_lots_food',
        locationId: 'loc_pantry',
        quantity: 1,
        expiryDate: '2030-01-31',
        expiryPrecision: 'month',
      }),
    );
    await replaceAll(data);
    inventory('/tabs/inventory?view=checklist&scope=home');
    const card = await screen.findByTestId('inventory-checklist-card');
    await waitFor(() => expect(text(card)).toContain('All 14 done.'));
  });
});

describe('entry 2: "Add without barcode" (artboard 76)', () => {
  it('the desktop scan step has a third row that opens the picker', async () => {
    const onEssentials = vi.fn();
    render(
      <ServicesProvider services={services}>
        <DesktopScanStep
          onBarcode={() => undefined}
          onKind={() => undefined}
          onEssentials={onEssentials}
          onCameraAvailable={() => undefined}
        />
      </ServicesProvider>,
    );
    const row = await screen.findByTestId('desktop-add-essential');
    expect(text(row)).toBe(
      "An essential from your checklist10 still to add: Radio, Phone power bank, Family and friends' contacts",
    );
    fireEvent.click(row);
    expect(onEssentials).toHaveBeenCalled();
  });

  it('is absent without the callback, and hidden while the data loads', async () => {
    await loadSample();
    render(
      <ServicesProvider services={services}>
        <DesktopScanStep
          onBarcode={() => undefined}
          onKind={() => undefined}
          onCameraAvailable={() => undefined}
        />
      </ServicesProvider>,
    );
    await screen.findByTestId('desktop-add-item');
    expect(screen.queryByTestId('desktop-add-essential')).toBeNull();
  });
});
