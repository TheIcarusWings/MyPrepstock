// SPDX-License-Identifier: GPL-3.0-only
// The Kit review over fake-indexeddb with the canvas sample household (Appendix A, 24 Nov 2026):
// starting with frozen checks, ticking, progress, the note, marking done, S9 and pt-PT (T13).
import { IonApp } from '@ionic/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, loadNamespaces, setLanguage } from '../../../i18n';
import { createFakeServices, type FakeServices } from '../../../services/services.fake';
import { loadSample, setupData, type Harness } from '../../../test/dataHarness';
import { ServicesProvider } from '../../hooks/useServices';
import { setAppMode } from '../../theme/mode';
import { KitReviewScreen } from './KitReviewScreen';

const reconcile = vi.fn(() => Promise.resolve());
vi.mock('../../hooks/useReconcile', () => ({ useReconcile: () => reconcile }));

let h: Harness;
let services: FakeServices;
const onClose = vi.fn();
const onOpen = vi.fn();

beforeAll(async () => {
  await initI18n('en');
  await loadNamespaces(['kitReview', 'inventory']);
});

beforeEach(async () => {
  setAppMode('ios');
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
  reconcile.mockClear();
  onClose.mockClear();
  onOpen.mockClear();
  h = await setupData();
  services = createFakeServices(h.clock);
  await loadSample();
  // The canvas household is Portuguese: its checklist is the Portugal preset (3 of 14).
  await services.repositories.settings.update({ countryPresetId: 'pt' });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await setLanguage('en');
});

function renderScreen() {
  return render(
    <IonApp>
      <MemoryRouter initialEntries={['/kit-review']}>
        <ServicesProvider services={services}>
          <KitReviewScreen onClose={onClose} onOpen={onOpen} />
        </ServicesProvider>
      </MemoryRouter>
    </IonApp>,
  );
}

async function openScreen() {
  const view = renderScreen();
  await screen.findByTestId('kit-review');
  return view;
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const checks = () => screen.getAllByTestId('kit-check');
const check = (id: string) => checks().find((el) => el.dataset['check'] === id)!;
const progress = () => text(screen.getByTestId('kit-review-progress'));
const tick = (id: string) => fireEvent.click(within(check(id)).getByTestId('kit-check-tick'));

describe('starting a review', () => {
  it('creates the review in progress with 8 frozen checks', async () => {
    await openScreen();
    const reviews = await services.repositories.kitReviews.list();
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      startedOn: '2026-11-24',
      completedOn: null,
      done: {},
      note: null,
      checkIds: [
        'loc:loc_pantry',
        'loc:loc_garage',
        'loc:loc_go_bag',
        'loc:loc_bathroom',
        'dates',
        'waterRefill',
        'lightPower',
        'essentials',
      ],
    });
    expect(checks()).toHaveLength(8);
    expect(progress()).toBe('0 of 8 checks done');
    expect(text(screen.getByTestId('kit-review-subtitle'))).toBe(
      'Six-monthly check · started 24 Nov 2026',
    );
    expect(text(screen.getByTestId('kit-review-saved'))).toBe('Saved as you go');
  });

  it('prints the facts under each check', async () => {
    await openScreen();
    expect(text(check('loc:loc_pantry'))).toMatch(/^Pantry\d+ batches to check$/);
    expect(text(check('loc:loc_bathroom'))).toBe('Bathroom1 batch to check');
    expect(text(check('dates'))).toBe(
      'Use or replace what is due1 expired · 2 within 7 days · 2 within 30 days',
    );
    expect(text(check('waterRefill'))).toBe(
      'Refill self-filled water2 containers, filled 12 Jun 2026 · due 12 Dec 2026',
    );
    expect(text(check('lightPower'))).toBe(
      'Test torch and spare batteriesLanterna, Pilhas AA (8). Switch on for 10 seconds',
    );
    expect(text(check('essentials'))).toBe(
      'Review the essentials checklist3 of 14 · missing: personal hygiene products, change of clothes and 7 moreAdd missing essentials',
    );
    // add-essentials.md E 3 entry 5: the link beside the row opens the picker, At home.
    expect(screen.getByTestId('kit-review-add-essentials')).toHaveAttribute('href', '/essentials');
  });

  it('is the same review when the screen is opened again, and its checks stay frozen', async () => {
    const first = await openScreen();
    first.unmount();
    // A place added after the review started is not part of it.
    await services.repositories.locations.create('Shed');
    await openScreen();
    expect(await services.repositories.kitReviews.list()).toHaveLength(1);
    expect(checks()).toHaveLength(8);
  });

  it('S9: a household without self-filled water has no water check', async () => {
    await h.db.batches.delete('b_jerrican');
    await openScreen();
    const review = (await services.repositories.kitReviews.list())[0]!;
    expect(review.checkIds).not.toContain('waterRefill');
    expect(checks()).toHaveLength(7);
    expect(progress()).toBe('0 of 7 checks done');
    expect(screen.queryByText('Refill self-filled water')).toBeNull();
  });
});

describe('ticking and leaving', () => {
  it('ticks checks, shows "3 of 8 checks done", and keeps them after leaving the screen', async () => {
    const view = await openScreen();
    tick('loc:loc_pantry');
    tick('loc:loc_garage');
    tick('dates');
    await waitFor(() => expect(progress()).toBe('3 of 8 checks done'));
    expect(screen.getByRole('img', { name: '3 of 8 checks done' })).toHaveAttribute('data-percent', '38');
    expect(text(screen.getByTestId('kit-review-minutes'))).toBe('About 10 minutes left');
    expect(within(check('dates')).getByTestId('kit-check-tick')).toHaveAttribute('aria-pressed', 'true');
    expect(text(check('loc:loc_pantry'))).toMatch(/^Pantry\d+ batches confirmed$/);

    view.unmount();
    await openScreen();
    await waitFor(() => expect(progress()).toBe('3 of 8 checks done'));
    expect(within(check('loc:loc_garage')).getByTestId('kit-check-tick')).toHaveAttribute('aria-pressed', 'true');
    expect(within(check('essentials')).getByTestId('kit-check-tick')).toHaveAttribute('aria-pressed', 'false');
  });

  it('a tick can be taken back', async () => {
    await openScreen();
    tick('dates');
    await waitFor(() => expect(progress()).toBe('1 of 8 checks done'));
    tick('dates');
    await waitFor(() => expect(progress()).toBe('0 of 8 checks done'));
  });

  it('each check opens its filtered list', async () => {
    await openScreen();
    const open = (id: string) => fireEvent.click(within(check(id)).getByTestId('kit-check-open'));
    open('loc:loc_garage');
    open('dates');
    open('waterRefill');
    open('lightPower');
    open('essentials');
    expect(onOpen.mock.calls.map((c) => c[0])).toEqual([
      '/tabs/inventory?location=loc_garage',
      '/tabs/expiring',
      '/tabs/inventory?category=cat_water',
      '/tabs/inventory?category=cat_light_power',
      '/tabs/inventory?view=checklist',
    ]);
  });

  it('Close leaves the screen', async () => {
    await openScreen();
    fireEvent.click(screen.getByTestId('kit-review-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('the note', () => {
  it('is saved as you type and comes back', async () => {
    const view = await openScreen();
    fireEvent.change(screen.getByTestId('kit-review-note'), { target: { value: 'Buy 12 bottles' } });
    fireEvent.blur(screen.getByTestId('kit-review-note'));
    await waitFor(async () =>
      expect((await services.repositories.kitReviews.list())[0]?.note).toBe('Buy 12 bottles'),
    );
    view.unmount();
    await openScreen();
    await waitFor(() => expect(screen.getByTestId('kit-review-note')).toHaveValue('Buy 12 bottles'));
  });

  it('is saved when the screen is left before the delay ends', async () => {
    const view = await openScreen();
    fireEvent.change(screen.getByTestId('kit-review-note'), { target: { value: 'Torch batteries' } });
    view.unmount();
    await waitFor(async () =>
      expect((await services.repositories.kitReviews.list())[0]?.note).toBe('Torch batteries'),
    );
  });
});

describe('Mark review done', () => {
  it('shows the next date, sets completedOn, reconciles the notifications and shows the done state', async () => {
    await openScreen();
    expect(text(screen.getByTestId('kit-review-next'))).toBe(
      'Next review after this one: 24 May 2027',
    );
    fireEvent.change(screen.getByTestId('kit-review-note'), { target: { value: 'All good' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('kit-review-done'));
    });
    await screen.findByTestId('kit-review-complete');

    const [review] = await services.repositories.kitReviews.list();
    expect(review).toMatchObject({ completedOn: '2026-11-24', note: 'All good' });
    expect(reconcile).toHaveBeenCalledTimes(1);
    expect(reconcile).toHaveBeenCalledWith('kitReview');
    expect(text(screen.getByTestId('kit-review-next-date'))).toBe('Next review: 24 May 2027');
    expect(screen.queryByTestId('kit-review-done')).toBeNull();
    // The review just completed is not started again.
    expect(await services.repositories.kitReviews.list()).toHaveLength(1);
    fireEvent.click(screen.getByTestId('kit-review-close-done'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is allowed before every check is ticked', async () => {
    await openScreen();
    expect(screen.getByTestId('kit-review-done')).toBeEnabled();
  });

  it('a review completed on an earlier day is followed by a new one', async () => {
    const first = await services.repositories.kitReviews.start(['dates'], '2026-05-24');
    await services.repositories.kitReviews.complete(first.id, '2026-05-24');
    await openScreen();
    expect(progress()).toBe('0 of 8 checks done');
    expect(await services.repositories.kitReviews.list()).toHaveLength(2);
  });
});

describe('pt-PT', () => {
  it('shows the screen in Portuguese', async () => {
    await openScreen();
    await act(() => setLanguage('pt-PT'));
    expect(progress()).toBe('0 de 8 verificações feitas');
    expect(text(screen.getByTestId('kit-review-saved'))).toBe('Guardado automaticamente');
    expect(text(screen.getByTestId('kit-review-subtitle'))).toBe('Revisão semestral · iniciada a 24 nov. 2026');
    expect(text(screen.getByTestId('kit-review-next'))).toBe('Próxima revisão depois desta: 24 mai. 2027');
    expect(screen.getByTestId('kit-review-done')).toHaveTextContent('Marcar revisão como feita');
  });
});
