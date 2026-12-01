// SPDX-License-Identifier: GPL-3.0-only
// The result review and the first-use download screen of "Read from label" (docs/design/label-check.md
// §4.4, §4.6; artboards 52, 58): rows with their letters and confidence, the letters repeated in the
// photo's text alternative, a correction becoming the user's, the multipack choice, "was …" for a
// value already on the card; the size shown before the download, progress, offline and failure.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { draftFromCache, emptyDraft, type CheckRole } from '../../../domain/labelCheck';
import { defaultChoice, readLabel, type LabelRead, type OcrLine, type OcrPage, type ReadChoice } from '../../../domain/labelRead';
import type { LabelDraft } from '../../../domain/types';
import { initI18n, loadNamespaces } from '../../../i18n';
import type { DownloadProgress } from '../../../services/labelReader/types';
import { setAppMode } from '../../theme/mode';
import { downloadError, DownloadView, FailedView, failedWhy, photoFrom, ResultView, type Photo } from './ReadLabelSheet';

beforeAll(async () => {
  await initI18n('en');
  await loadNamespaces(['labelReader']);
  setAppMode('ios');
});
afterEach(() => cleanup());

type Tf = (key: string, options?: Record<string, unknown>) => string;

function page(lines: string[], low: Record<string, number> = {}): OcrPage {
  const out: OcrLine[] = lines.map((text, row) => {
    let x = 0;
    const words = text.split(/\s+/).map((w) => {
      const word = { text: w, confidence: low[w] ?? 0.95, box: { x, y: row * 20, w: w.length * 8, h: 16 } };
      x += w.length * 8 + 8;
      return word;
    });
    return { text, confidence: 0.95, box: { x: 0, y: row * 20, w: x, h: 16 }, words };
  });
  return { width: 400, height: 200, lines: out };
}

const photo = (): Photo => {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 200;
  return { canvas, url: null };
};

function Result({ read, role = 'food', draft = emptyDraft(), onUse }: { read: LabelRead; role?: CheckRole; draft?: LabelDraft; onUse?: (c: ReadChoice) => void }) {
  const [choice, setChoice] = useState(() => defaultChoice(read, role));
  const shot = useRef(photo());
  const tRef = useRef<HTMLHeadingElement>(null);
  return (
    <TranslatedResult titleRef={tRef} draft={draft} role={role} read={read} choice={choice} setChoice={setChoice} photo={shot.current} onUse={() => onUse?.(choice)} />
  );
}

interface HostProps {
  titleRef: RefObject<HTMLHeadingElement>;
  draft: LabelDraft;
  role: CheckRole;
  read: LabelRead;
  choice: ReadChoice;
  setChoice(c: ReadChoice): void;
  photo: Photo;
  onUse(): void;
}

/** ResultView with the namespace's own `t`. */
function TranslatedResult(props: HostProps) {
  const { t } = useTranslation('labelReader');
  return (
    <ResultView
      t={t as unknown as Tf}
      titleRef={props.titleRef}
      draft={props.draft}
      role={props.role}
      system="metric"
      photo={props.photo}
      read={props.read}
      choice={props.choice}
      onChoice={props.setChoice}
      onUse={props.onUse}
      onPhotoNet={() => undefined}
      onType={() => undefined}
    />
  );
}

function Download(props: { bytes: number; progress: DownloadProgress | null; error: 'offline' | 'failed' | null; onDownload?: () => void; onType?: () => void }) {
  const { t } = useTranslation('labelReader');
  const tRef = useRef<HTMLHeadingElement>(null);
  return (
    <DownloadView
      t={t as unknown as Tf}
      titleRef={tRef}
      bytes={props.bytes}
      progress={props.progress}
      error={props.error}
      languages="Portuguese and English"
      onDownload={props.onDownload ?? (() => undefined)}
      onCancel={() => undefined}
      onType={props.onType ?? (() => undefined)}
    />
  );
}

const BEANS = readLabel(page(['por 100 g', 'Energia 412 kJ / 98 kcal', 'Peso líquido 400 g ℮']));

describe('the result review (§4.4)', () => {
  it('lettered rows, read clearly with the kJ match, the sum, and the same letters in the photo text', () => {
    render(<Result read={BEANS} />);
    const energy = screen.getByTestId('read-row-energy');
    expect(energy).toHaveTextContent('A');
    expect(energy).toHaveTextContent('98 kcal per 100 g');
    expect(energy).toHaveTextContent('Read clearly · matches 412 kJ');
    expect(energy).toHaveAccessibleName('A. Energy: 98 kcal per 100 g. Read clearly · matches 412 kJ. Edit');
    expect(screen.getByTestId('read-row-size')).toHaveAccessibleName('B. Size of one: 400 g. Read clearly. Edit');
    expect(screen.getByTestId('read-sum')).toHaveTextContent('Counts as 392 kcal each');
    expect(screen.getByRole('img', { name: 'Your photo of the label. Marked A: 98 kcal per 100 g. Marked B: 400 g.' })).toBeInTheDocument();
  });

  it('"Check this" with its reason, never a percentage', () => {
    const read = readLabel(page(['por 100 g', 'Energia 412 kJ / 98 kcal', 'Peso líquido 400 g'], { '400': 0.5 }));
    render(<Result read={read} />);
    const size = screen.getByTestId('read-row-size');
    expect(size).toHaveTextContent('Check this');
    expect(size).toHaveTextContent('Faint print');
    expect(size.textContent).not.toMatch(/%/);
  });

  it('a correction is the user’s and is what "Use these" applies', () => {
    const onUse = vi.fn();
    render(<Result read={BEANS} onUse={onUse} />);
    fireEvent.click(screen.getByTestId('read-row-energy'));
    fireEvent.change(screen.getByTestId('read-input-energy'), { target: { value: '95' } });
    fireEvent.click(screen.getByTestId('read-done-energy'));
    expect(screen.getByTestId('read-row-energy')).toHaveTextContent('95 kcal per 100 gCorrected by you');
    fireEvent.click(screen.getByTestId('read-use'));
    expect(onUse.mock.calls[0]?.[0].energy).toMatchObject({ kcal: 95, source: 'user' });
  });

  it('a value already on the card is named under the new one', () => {
    const draft = draftFromCache({
      barcode: '5601234000011',
      status: 'found',
      fetchedAt: '2026-11-20T10:00:00.000Z',
      name: 'Feijão',
      brand: null,
      quantityText: '400 g',
      volumeMl: null,
      massG: 400,
      kcalPer100: 120,
      kcalBasis: 'g',
      categoryHint: 'cat_food',
      lang: 'pt',
    });
    render(<Result read={BEANS} draft={draft} />);
    expect(screen.getByTestId('read-row-energy')).toHaveTextContent('was 120 kcal per 100 g');
    expect(screen.getByTestId('read-row-size')).not.toHaveTextContent('was');
  });

  it('a multipack: single ones by default, the whole pack on request', () => {
    const onUse = vi.fn();
    render(<Result read={readLabel(page(['Natural mineral water', '6 x 1,5 L']))} role="water" onUse={onUse} />);
    expect(screen.getByTestId('read-pack-single')).toBeChecked();
    expect(screen.getByTestId('read-sum')).toHaveTextContent('Counts as 1.5 L each');
    fireEvent.click(screen.getByTestId('read-pack-whole'));
    expect(screen.getByTestId('read-sum')).toHaveTextContent('Counts as 9 L each');
    fireEvent.click(screen.getByTestId('read-use'));
    expect(onUse.mock.calls[0]?.[0]).toMatchObject({ packCount: null, size: { amount: 9000 } });
    // Water has no energy row.
    expect(screen.queryByTestId('read-row-energy')).toBeNull();
  });

  it('a value not found offers typing and a photo of the net weight', () => {
    render(<Result read={readLabel(page(['per 100 g', 'Energy 1490 kJ / 351 kcal']))} />);
    const size = screen.getByTestId('read-row-size');
    expect(size).toHaveTextContent('Not found');
    expect(screen.getByTestId('read-type-size')).toHaveTextContent('Type it');
    expect(screen.getByTestId('read-photo-net')).toHaveTextContent('Photograph the net weight');
  });
});

describe('the photo is never left behind (§4.7)', () => {
  const fakeCanvas = () => {
    let done: (blob: Blob | null) => void = () => undefined;
    const canvas = { width: 400, height: 200, toBlob: (cb: (blob: Blob | null) => void) => (done = cb) } as unknown as HTMLCanvasElement;
    return { canvas, finish: () => done(new Blob(['jpeg'])) };
  };

  it('a sheet closed while the photo copy is made drops the copy and the pixels', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mp/1');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      const { canvas, finish } = fakeCanvas();
      const closed = new AbortController();
      const making = photoFrom(canvas, closed.signal);
      closed.abort();
      finish();
      await expect(making).resolves.toBeNull();
      expect(create).toHaveBeenCalledOnce();
      expect(revoke).toHaveBeenCalledWith('blob:mp/1');
      expect(canvas.width).toBe(0);
    } finally {
      create.mockRestore();
      revoke.mockRestore();
    }
  });

  it('an open sheet gets the photo with its URL', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mp/2');
    try {
      const { canvas, finish } = fakeCanvas();
      const making = photoFrom(canvas, new AbortController().signal);
      finish();
      await expect(making).resolves.toEqual({ canvas, url: 'blob:mp/2' });
      expect(canvas.width).toBe(400);
    } finally {
      create.mockRestore();
    }
  });
});

describe('the first-use download (§4.6)', () => {
  it('shows the size first and what is (not) sent; one tap starts it', () => {
    const onDownload = vi.fn();
    render(<Download bytes={4_089_232} progress={null} error={null} onDownload={onDownload} />);
    expect(screen.getByRole('heading', { name: 'One download, then it works offline' })).toBeInTheDocument();
    expect(screen.getByTestId('read-download-size')).toHaveTextContent('4.1 MB');
    expect(screen.getByText(/needs the reading data for Portuguese and English/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing about you or your stock/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('read-download-start'));
    expect(onDownload).toHaveBeenCalledOnce();
  });

  it('progress replaces the button and can be cancelled', () => {
    render(<Download bytes={4_000_000} progress={{ done: 1_000_000, total: 4_000_000 }} error={null} />);
    expect(screen.queryByTestId('read-download-start')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Download progress' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByTestId('read-download-progress')).toHaveTextContent('1.0 of 4.0 MB');
    expect(screen.getByTestId('read-download-cancel')).toBeInTheDocument();
  });

  it('offline: says it needs internet once, offers typing, no download button', () => {
    const onType = vi.fn();
    render(<Download bytes={4_000_000} progress={null} error="offline" onType={onType} />);
    expect(screen.getByRole('heading', { name: 'Needs internet once' })).toBeInTheDocument();
    expect(screen.queryByTestId('read-download-start')).toBeNull();
    fireEvent.click(screen.getByTestId('read-type'));
    expect(onType).toHaveBeenCalledOnce();
  });

  it('a download cut off by a lost connection can be started again once back online', () => {
    // The attempt ended as "offline"; the offline screen has no button, so it must not stay.
    expect(downloadError('offline', false)).toBe('offline');
    expect(downloadError('offline', true)).toBeNull();
    expect(downloadError('failed', true)).toBe('failed');
    expect(downloadError('failed', false)).toBe('offline');
    expect(downloadError(null, true)).toBeNull();
    render(<Download bytes={3_000_000} progress={null} error={downloadError('offline', true)} />);
    expect(screen.getByTestId('read-download-start')).toHaveTextContent('3.0 MB');
  });

  it('a failed download keeps what it has and offers to try again', () => {
    render(<Download bytes={3_000_000} progress={null} error="failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent('What was already downloaded is kept');
    expect(screen.getByTestId('read-download-start')).toHaveTextContent('Try again · 3.0 MB');
  });
});

describe('could not read', () => {
  function Failed({ why }: { why: Parameters<typeof FailedView>[0]['why'] }) {
    const { t } = useTranslation('labelReader');
    const ref = useRef<HTMLHeadingElement>(null);
    return <FailedView t={t as unknown as Tf} titleRef={ref} why={why} onRetry={() => undefined} onType={() => undefined} onOtherScript={() => undefined} />;
  }

  it('an iPhone whose iOS lacks the alphabet: says so and offers typing, no download', () => {
    expect(failedWhy('unsupported')).toBe('language');
    expect(failedWhy('timeout')).toBe('timeout');
    expect(failedWhy('engineFailed')).toBe('engine');
    render(<Failed why="language" />);
    expect(screen.getByTestId('read-failed').dataset['why']).toBe('language');
    expect(screen.getByText(/iOS 16 or later can/)).toBeTruthy();
    expect(screen.getByTestId('read-type').textContent).toBe('Type it instead');
    expect(screen.queryByTestId('read-download-start')).toBeNull();
  });
});
