// SPDX-License-Identifier: GPL-3.0-only
// "Read from label" (docs/design/label-check.md §4.2–§4.7; canvas row "Add flow: check and read the
// label", artboards 51 to 53 and 58; ADR-0009): the first-use download (size first, then progress),
// the camera with its frame guide and tips (or a picked photo), reading on the device, the result
// with the numbers outlined on the photo, and "could not read". Every value is confirmed by the
// user: "Use these" hands the working copy back to the check card, whose rules run on it. The photo
// lives in memory only and is dropped when this screen moves on; it is never stored or sent.
// A full-screen sheet on a phone, a dialog in the desktop layout. This module is a lazy chunk.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { IonModal } from '@ionic/react';
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { parseEnergyInput, parseSizeInput, type CheckRole, type LabelField } from '../../../domain/labelCheck';
import {
  applyRead,
  defaultChoice,
  readFoundAnything,
  readLabel,
  readMarks,
  type LabelRead,
  type OcrBox,
  type ReadChoice,
  type ReadReason,
} from '../../../domain/labelRead';
import type { Language } from '../../../domain/languages';
import { unitKcal } from '../../../domain/product';
import type { LabelDraft, UnitSystem } from '../../../domain/types';
import { formatList, formatNumber, unitSymbol } from '../../../i18n/format';
import { LABEL_SCRIPTS, languagesFor, languagesForScript, type LabelScript, type OcrLang } from '../../../domain/labelLanguages';
import type { CameraSession, DownloadProgress, ReadError } from '../../../services/labelReader/types';
import { useBackClose } from '../../hooks/useBackClose';
import { useSettings } from '../../hooks/useInventory';
import { useLayout } from '../../hooks/useLayout';
import { useOnline } from '../../hooks/useOnline';
import { useServices } from '../../hooks/useServices';
import { kcalText, massText, volumeText } from '../../pages/item/format';
import { APP_HOST, SELF_HOSTED } from '../../../hosting';
import './readLabel.css';

type Tf = (key: string, options?: Record<string, unknown>) => string;

export interface ReadLabelSheetProps {
  draft: LabelDraft;
  role: CheckRole;
  system: UnitSystem;
  onClose(): void;
  onUse(next: LabelDraft): void;
  onTypeInstead(field: LabelField): void;
  onSkip?(): void;
}

/* ------------------------------------------------------------------ the flow */

type Phase =
  | { kind: 'checking' }
  | { kind: 'download'; bytes: number; progress: DownloadProgress | null; error: 'offline' | 'failed' | null }
  | { kind: 'capture' }
  | { kind: 'reading'; photo: Photo }
  | { kind: 'result'; photo: Photo; read: LabelRead; choice: ReadChoice }
  | { kind: 'failed'; why: FailedWhy }
  | { kind: 'script' };

export interface Photo {
  canvas: HTMLCanvasElement;
  url: string | null;
}

/** §4.7: the photo is dropped — its pixels and its object URL — as soon as the screen moves on. */
function dropPhoto(photo: Photo | null | undefined): void {
  if (!photo) return;
  if (photo.url) URL.revokeObjectURL(photo.url);
  photo.canvas.width = 0;
  photo.canvas.height = 0;
}

/**
 * The photo for the reading and result screens: its canvas and an object URL of a JPEG copy.
 * Making the copy takes a moment; if the sheet was closed meanwhile (`signal`), nothing will ever
 * show or drop this photo, so it is dropped here and `null` is returned.
 */
export async function photoFrom(canvas: HTMLCanvasElement, signal: AbortSignal): Promise<Photo | null> {
  const url = await new Promise<string | null>((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/jpeg', 0.9);
    } catch {
      resolve(null);
    }
  });
  const photo: Photo = { canvas, url };
  if (signal.aborted) {
    dropPhoto(photo);
    return null;
  }
  return photo;
}

/**
 * What the download screen says. Offline is the device's state now, not the outcome of the last
 * attempt: a download cut off by a lost connection must offer the button again once the device is
 * back online (the offline screen has none).
 */
export function downloadError(last: 'offline' | 'failed' | null, online: boolean): 'offline' | 'failed' | null {
  if (!online) return 'offline';
  return last === 'offline' ? null : last;
}

/** Why "could not read": `language` is an iPhone whose iOS lacks the label's alphabet. */
export type FailedWhy = 'nothing' | 'timeout' | 'engine' | 'language';

/** The failure screen for a reading that ended without a page. */
export function failedWhy(error: ReadError): FailedWhy {
  if (error === 'timeout') return 'timeout';
  // iPhone: Vision on this iOS lacks the label's language; nothing is downloaded instead.
  if (error === 'unsupported') return 'language';
  return 'engine';
}

const photoOf = (phase: Phase): Photo | null => (phase.kind === 'reading' || phase.kind === 'result' ? phase.photo : null);

const MB = 1_000_000;
const mb = (bytes: number) => formatNumber(Math.max(0.1, bytes / MB), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Language names for the download text ("Portuguese and English"), in the app language. */
const BCP47: Record<OcrLang, string> = {
  eng: 'en',
  por: 'pt',
  spa: 'es',
  fra: 'fr',
  deu: 'de',
  ita: 'it',
  pol: 'pl',
  rus: 'ru',
  jpn: 'ja',
  chi_sim: 'zh-Hans',
};

function languageNames(langs: readonly OcrLang[], appLanguage: Language): string {
  let names: string[];
  try {
    const display = new Intl.DisplayNames([appLanguage], { type: 'language' });
    names = langs.map((l) => display.of(BCP47[l]) ?? BCP47[l]);
  } catch {
    names = langs.map((l) => BCP47[l]);
  }
  return formatList(names, 'and', appLanguage);
}

/* ------------------------------------------------------------------ icons */

const svg = (d: ReactNode, size = 22) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className="mp-read__svg">
    {d}
  </svg>
);
const ICON = {
  close: svg(<path d="M6 6l12 12M18 6 6 18" />),
  back: svg(<path d="m15 6-6 6 6 6" />),
  torch: svg(<path d="M13 3 5 14h6l-1 7 8-11h-6z" />, 24),
  picture: svg(
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="m4 16 4.5-4.5 4 4 2.5-2.5 5 5" />
      <circle cx="15.5" cy="9.5" r="1.2" />
    </>,
    24,
  ),
  tick: svg(<path d="m5 12.5 4.5 4.5L19 7.5" />, 14),
  info: svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16h.1" />
    </>,
    13,
  ),
  pen: svg(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />, 20),
  download: svg(<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" />, 28),
  noRead: svg(<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 10h8M8 14h5" />, 28),
  closer: svg(
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5M11 8.5v5M8.5 11h5" />
    </>,
    18,
  ),
  light: svg(<path d="M13 3 5 14h6l-1 7 8-11h-6z" />, 18),
  side: svg(
    <>
      <rect x="6" y="4" width="12" height="16" rx="2" />
      <path d="M9 9h6M9 12.5h6M9 16h3" />
    </>,
    18,
  ),
  camera: svg(
    <>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </>,
    20,
  ),
  cameraOff: svg(
    <>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <path d="M4 4l16 16" />
    </>,
    30,
  ),
};

/* ------------------------------------------------------------------ the sheet */

export default function ReadLabelSheet(props: ReadLabelSheetProps) {
  const { draft, role, system, onClose, onUse, onTypeInstead, onSkip } = props;
  const { t: tt } = useTranslation('labelReader');
  const t = tt as unknown as Tf;
  const { labelReader } = useServices();
  const settings = useSettings();
  const appLanguage: Language = settings?.language ?? 'en';
  const settingsLoaded = settings !== undefined;
  const layout = useLayout();
  const desktop = layout !== 'compact';
  const online = useOnline();
  // The app language plus English, or the alphabet picked on the failure screen.
  const [script, setScript] = useState<LabelScript | null>(null);
  const langsKey = (script ? languagesForScript(script, appLanguage) : languagesFor(appLanguage)).join('+');
  const langs = useMemo(() => langsKey.split('+') as OcrLang[], [langsKey]);
  const [phase, setPhase] = useReducer((prev: Phase, next: Phase) => {
    // Whatever comes next, a photo the next screen does not show is dropped now.
    const before = photoOf(prev);
    if (before && photoOf(next) !== before) dropPhoto(before);
    return next;
  }, { kind: 'checking' });
  const [isOpen, setIsOpen] = useState(true);
  /** A value kept from the first photo while the second one ("Photograph the net weight") is taken. */
  const carry = useRef<ReadChoice['energy']>(null);
  const work = useRef<AbortController | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [announce, setAnnounce] = useState('');

  const stopWork = () => {
    work.current?.abort();
    work.current = null;
  };
  const latestPhase = useRef(phase);
  latestPhase.current = phase;
  useEffect(
    () => () => {
      // Leaving the sheet: any reading or download stops and the photo goes.
      stopWork();
      dropPhoto(photoOf(latestPhase.current));
    },
    [],
  );

  const close = useCallback(() => {
    stopWork();
    setIsOpen(false);
  }, []);
  /** What to do once the sheet has gone ("Use these", "Type it instead", "Skip for now"). */
  const afterClose = useRef<(() => void) | null>(null);
  const finish = (after: () => void) => {
    stopWork();
    dropPhoto(photoOf(phase));
    afterClose.current = after;
    setIsOpen(false);
  };

  /* ---- what the chosen languages still need */
  const check = useCallback(
    async (wanted: OcrLang[]) => {
      setPhase({ kind: 'checking' });
      try {
        const status = await labelReader.status(wanted);
        setPhase(status.ready ? { kind: 'capture' } : { kind: 'download', bytes: status.downloadBytes, progress: null, error: null });
      } catch {
        setPhase({ kind: 'download', bytes: 0, progress: null, error: 'failed' });
      }
    },
    [labelReader],
  );
  useEffect(() => {
    // Wait for the settings: the languages follow the app language.
    if (settingsLoaded) void check(langs);
  }, [check, langs, settingsLoaded]);

  // Focus follows the screen; the live region says what happened.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [phase.kind]);

  const startDownload = async () => {
    stopWork();
    const controller = new AbortController();
    work.current = controller;
    const total = phase.kind === 'download' ? phase.bytes : 0;
    setPhase({ kind: 'download', bytes: total, progress: { done: 0, total }, error: null });
    let lastShown = -1;
    const outcome = await labelReader.download(
      langs,
      (p) => {
        if (controller.signal.aborted) return;
        const percent = p.total > 0 ? Math.floor((p.done / p.total) * 10) * 10 : 0;
        if (percent !== lastShown) {
          lastShown = percent;
          setAnnounce(t('download.progressA11y', { percent }));
        }
        setPhase({ kind: 'download', bytes: p.total || total, progress: p, error: null });
      },
      controller.signal,
    );
    if (controller.signal.aborted && outcome !== 'done') return;
    work.current = null;
    if (outcome === 'done') {
      setAnnounce(t('download.done'));
      void check(langs);
    } else if (outcome === 'cancelled') {
      void check(langs);
    } else {
      setPhase({ kind: 'download', bytes: total, progress: null, error: outcome });
    }
  };

  const read = async (canvas: HTMLCanvasElement) => {
    stopWork();
    const controller = new AbortController();
    work.current = controller;
    const photo = await photoFrom(canvas, controller.signal);
    if (!photo) return;
    setPhase({ kind: 'reading', photo });
    setAnnounce(t('reading.working'));
    const outcome = await labelReader.read(canvas, langs, controller.signal);
    if (controller.signal.aborted) {
      if (photoOf(latestPhase.current) === photo) setPhase({ kind: 'capture' });
      return;
    }
    work.current = null;
    if (!outcome.ok) {
      if (outcome.error === 'needsDownload') {
        void check(langs);
        return;
      }
      setPhase({ kind: 'failed', why: failedWhy(outcome.error) });
      setAnnounce(t('failed.title'));
      return;
    }
    const result = readLabel(outcome.page);
    const choice = defaultChoice(result, role);
    if (carry.current && !choice.energy) choice.energy = carry.current;
    carry.current = null;
    if (!readFoundAnything(result, role) && !choice.energy) {
      setPhase({ kind: 'failed', why: 'nothing' });
      setAnnounce(t('failed.title'));
      return;
    }
    setPhase({ kind: 'result', photo, read: result, choice });
    setAnnounce(t('result.title'));
  };

  const back = () => {
    if (phase.kind === 'reading') {
      stopWork();
      setPhase({ kind: 'capture' });
    } else if (phase.kind === 'result' || phase.kind === 'failed') setPhase({ kind: 'capture' });
    else if (phase.kind === 'script') setPhase({ kind: 'failed', why: 'nothing' });
    else close();
  };
  useBackClose(isOpen, back);

  const sizeMissing = role === 'water' ? draft.volumeMl === null && draft.massG === null : draft.massG === null && draft.volumeMl === null;
  const firstMissing: LabelField = !sizeMissing && role === 'food' && draft.kcalPer100 === null && draft.kcalPerUnit === null ? 'energy' : 'size';
  const typeInstead = (field: LabelField = firstMissing) => finish(() => onTypeInstead(field));

  /* ---- the screens */
  let body: ReactNode;
  let dark = false;
  switch (phase.kind) {
    case 'checking':
      body = (
        <div className="mp-read__center" role="status">
          <span className="mp-read__spinner" aria-hidden="true" />
          <h2 ref={titleRef} tabIndex={-1} className="mp-read__sr">
            {t('title')}
          </h2>
        </div>
      );
      break;
    case 'download':
      body = (
        <DownloadView
          t={t}
          titleRef={titleRef}
          bytes={phase.bytes}
          progress={phase.progress}
          error={phase.progress ? phase.error : downloadError(phase.error, online)}
          languages={languageNames(langs, appLanguage)}
          onDownload={() => void startDownload()}
          onCancel={() => {
            stopWork();
            void check(langs);
          }}
          onType={() => typeInstead()}
        />
      );
      break;
    case 'capture':
      dark = true;
      body = (
        <CaptureView
          t={t}
          titleRef={titleRef}
          onPhoto={(canvas) => void read(canvas)}
          onType={() => typeInstead()}
        />
      );
      break;
    case 'reading':
      dark = true;
      body = (
        <ReadingView
          t={t}
          titleRef={titleRef}
          photo={phase.photo}
          onCancel={() => {
            stopWork();
            setPhase({ kind: 'capture' });
          }}
          onType={() => typeInstead()}
        />
      );
      break;
    case 'result':
      body = (
        <ResultView
          t={t}
          titleRef={titleRef}
          draft={draft}
          role={role}
          system={system}
          photo={phase.photo}
          read={phase.read}
          choice={phase.choice}
          onChoice={(choice) => setPhase({ ...phase, choice })}
          onUse={() => {
            const next = applyRead(draft, phase.choice, role);
            finish(() => onUse(next));
          }}
          onPhotoNet={() => {
            carry.current = phase.choice.energy;
            setPhase({ kind: 'capture' });
          }}
          onType={(field) => typeInstead(field)}
        />
      );
      break;
    case 'failed':
      body = (
        <FailedView
          t={t}
          titleRef={titleRef}
          why={phase.why}
          onRetry={() => setPhase({ kind: 'capture' })}
          onType={() => typeInstead()}
          onSkip={onSkip ? () => finish(onSkip) : undefined}
          onOtherScript={() => setPhase({ kind: 'script' })}
        />
      );
      break;
    case 'script':
      body = (
        <ScriptView
          t={t}
          titleRef={titleRef}
          current={langs}
          appLanguage={appLanguage}
          vision={labelReader.engine === 'vision'}
          onPick={(picked) => {
            setScript(picked);
            // The alphabet already in use changes no language, so nothing else would leave this screen.
            if (languagesForScript(picked, appLanguage).join('+') === langsKey) void check(langs);
          }}
        />
      );
      break;
  }

  const showBack = phase.kind === 'reading' || phase.kind === 'result' || phase.kind === 'failed' || phase.kind === 'script';
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={() => {
        const after = afterClose.current;
        afterClose.current = null;
        after?.();
        onClose();
      }}
      className={`mp-read-modal${desktop ? ' mp-desk-modal mp-read-modal--desk' : ''}`}
      aria-labelledby="mp-read-title"
      data-testid="read-label-sheet"
    >
      <div
        className={`mp-read${dark ? ' mp-read--dark' : ''}`}
        data-phase={phase.kind}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close();
          }
        }}
      >
        <header className="mp-read__bar">
          {showBack ? (
            <button type="button" className="mp-read__nav" onClick={back} data-testid="read-back">
              {ICON.back}
              <span>{phase.kind === 'result' ? t('result.retake') : t('back')}</span>
            </button>
          ) : (
            <span className="mp-read__nav-spacer" />
          )}
          <span className="mp-read__bar-title" id="mp-read-title">
            {t('title')}
          </span>
          <button type="button" className="mp-read__icon" aria-label={t('close')} onClick={close} data-testid="read-close">
            {ICON.close}
          </button>
        </header>
        <div className="mp-read__body">{body}</div>
        <p className="mp-read__sr" aria-live="polite" data-testid="read-live">
          {announce}
        </p>
      </div>
    </IonModal>
  );
}

/* ------------------------------------------------------------------ download (artboard 58) */

export function DownloadView({
  t,
  titleRef,
  bytes,
  progress,
  error,
  languages,
  onDownload,
  onCancel,
  onType,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  bytes: number;
  progress: DownloadProgress | null;
  error: 'offline' | 'failed' | null;
  languages: string;
  onDownload(): void;
  onCancel(): void;
  onType(): void;
}) {
  const size = mb(bytes);
  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <section className="mp-read__page" data-testid="read-download">
      <div className="mp-read__lead">
        <span className="mp-read__badge">{ICON.download}</span>
        <h2 ref={titleRef} tabIndex={-1} className="mp-read__h">
          {error === 'offline' ? t('download.offlineTitle') : t('download.title')}
        </h2>
        <p className="mp-read__p">{error === 'offline' ? t('download.offline') : t('download.body', { languages })}</p>
      </div>
      <dl className="mp-read__group">
        <div className="mp-read__row">
          <dt>
            <span className="mp-read__t">{t('download.sizeLabel')}</span>
            <span className="mp-read__d">{languages}</span>
          </dt>
          <dd className="mp-read__v" data-testid="read-download-size">
            {t('download.size', { size })}
          </dd>
        </div>
        <div className="mp-read__row">
          <dt>
            <span className="mp-read__t">{t('download.sentLabel')}</span>
            <span className="mp-read__d">{SELF_HOSTED ? t('download.sentSelfHosted') : t('download.sent', { host: APP_HOST })}</span>
          </dt>
        </div>
        <div className="mp-read__row">
          <dt>
            <span className="mp-read__t">{t('download.photosLabel')}</span>
            <span className="mp-read__d">{t('download.photos')}</span>
          </dt>
        </div>
      </dl>
      {progress && (
        <div className="mp-read__progress" data-testid="read-download-progress">
          <div className="mp-read__progress-text">
            <span>{t('download.progress')}</span>
            <span>{t('download.progressOf', { done: mb(progress.done), total: mb(progress.total) })}</span>
          </div>
          <div className="mp-read__meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('download.progressLabel')}>
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}
      {error === 'failed' && (
        <p className="mp-read__note" role="alert" data-testid="read-download-failed">
          {t('download.failed')}
        </p>
      )}
      <div className="mp-read__actions">
        {progress ? (
          <button type="button" className="mp-read__btn mp-read__btn--text" onClick={onCancel} data-testid="read-download-cancel">
            {t('download.cancel')}
          </button>
        ) : error === 'offline' ? null : (
          <button type="button" className="mp-read__btn" onClick={onDownload} data-testid="read-download-start">
            {error === 'failed' ? t('download.retry', { size }) : t('download.action', { size })}
          </button>
        )}
        <button type="button" className="mp-read__btn mp-read__btn--text" onClick={onType} data-testid="read-type">
          {t('typeInstead')}
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ capture (artboard 51) */

type CameraState =
  | { kind: 'starting' }
  | { kind: 'live'; session: CameraSession }
  | { kind: 'denied' }
  | { kind: 'none' }
  | { kind: 'busy' };

function CaptureView({
  t,
  titleRef,
  onPhoto,
  onType,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  onPhoto(canvas: HTMLCanvasElement): void;
  onType(): void;
}) {
  const { labelCamera } = useServices();
  const video = useRef<HTMLVideoElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<CameraState>({ kind: 'starting' });
  const [torch, setTorch] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let cancelled = false;
    let session: CameraSession | null = null;
    void (async () => {
      const permission = await labelCamera.checkPermission().catch(() => 'prompt' as const);
      if (cancelled) return;
      if (permission === 'denied') return setCamera({ kind: 'denied' });
      if (permission === 'unavailable') return setCamera({ kind: 'none' });
      const started = await labelCamera.start(element);
      if (cancelled) {
        if (started.ok) started.session.stop();
        return;
      }
      if (!started.ok) {
        setCamera(started.error === 'permissionDenied' ? { kind: 'denied' } : started.error === 'cameraInUse' ? { kind: 'busy' } : { kind: 'none' });
        return;
      }
      session = started.session;
      setCamera({ kind: 'live', session });
    })();
    return () => {
      cancelled = true;
      session?.stop();
    };
  }, [labelCamera]);

  const shoot = () => {
    if (camera.kind !== 'live' || !guide.current || !video.current) return;
    const v = video.current.getBoundingClientRect();
    const g = guide.current.getBoundingClientRect();
    const canvas = camera.session.capture({ x: g.left - v.left, y: g.top - v.top, w: g.width, h: g.height }, { width: v.width, height: v.height });
    if (!canvas) {
      setError(true);
      return;
    }
    camera.session.stop();
    onPhoto(canvas);
  };

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    const canvas = await labelCamera.fromFile(chosen);
    if (!canvas) {
      setError(true);
      return;
    }
    if (camera.kind === 'live') camera.session.stop();
    onPhoto(canvas);
  };

  const blocked = camera.kind === 'denied' || camera.kind === 'none' || camera.kind === 'busy';
  const live = camera.kind === 'live' ? camera.session : null;
  return (
    <section className="mp-read__capture" data-testid="read-capture" data-camera={camera.kind}>
      <h2 ref={titleRef} tabIndex={-1} className="mp-read__sr">
        {t('capture.title')}
      </h2>
      <div className="mp-read__view">
        <video ref={video} className="mp-read__video" playsInline muted autoPlay aria-hidden="true" hidden={blocked || !!live?.previewUrl} />
        {live?.previewUrl && <img className="mp-read__video" src={live.previewUrl} alt="" aria-hidden="true" />}
        {blocked ? (
          <div className="mp-read__blocked" data-testid={`read-camera-${camera.kind}`}>
            {ICON.cameraOff}
            <p className="mp-read__blocked-title">{t(`capture.${camera.kind}.title`)}</p>
            <p>{t(`capture.${camera.kind}.body`)}</p>
          </div>
        ) : (
          <div className="mp-read__guide" ref={guide} role="img" aria-label={t('capture.guide')}>
            <svg aria-hidden="true" viewBox="0 0 318 330" preserveAspectRatio="none" className="mp-read__corners">
              <path d="M2 34V14A12 12 0 0 1 14 2h20M284 2h20a12 12 0 0 1 12 12v20M316 296v20a12 12 0 0 1-12 12h-20M34 328H14A12 12 0 0 1 2 316v-20" />
            </svg>
          </div>
        )}
      </div>
      <div className="mp-read__hint">
        <p className="mp-read__hint-title">{t('capture.instruction')}</p>
        <p className="mp-read__hint-body">{t('capture.sub')}</p>
        <ul className="mp-read__tips">
          {(['close', 'glare', 'round'] as const).map((tip) => (
            <li key={tip}>
              {ICON.tick}
              {t(`capture.tip.${tip}`)}
            </li>
          ))}
        </ul>
        {error && (
          <p className="mp-read__note mp-read__note--dark" role="alert">
            {t('capture.error')}
          </p>
        )}
      </div>
      <div className="mp-read__controls">
        {live?.torchAvailable ? (
          <button
            type="button"
            className="mp-read__round"
            aria-pressed={torch}
            aria-label={t(torch ? 'capture.torchOff' : 'capture.torchOn')}
            onClick={() => void live.setTorch(!torch).then((ok) => ok && setTorch(!torch))}
            data-testid="read-torch"
          >
            {ICON.torch}
          </button>
        ) : (
          <span className="mp-read__round-spacer" />
        )}
        <button
          type="button"
          className="mp-read__shutter"
          aria-label={t('capture.shutter')}
          onClick={shoot}
          disabled={!live}
          data-testid="read-shutter"
        >
          <span />
        </button>
        <button type="button" className="mp-read__round" aria-label={t('capture.pick')} onClick={() => file.current?.click()} data-testid="read-pick">
          {ICON.picture}
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void pick(e)} data-testid="read-file" />
      </div>
      {blocked && (
        <button type="button" className="mp-read__btn mp-read__btn--light" onClick={() => file.current?.click()} data-testid="read-pick-blocked">
          {t('capture.pickLabel')}
        </button>
      )}
      <button type="button" className="mp-read__link" onClick={onType} data-testid="read-type">
        {t('typeInstead')}
      </button>
      <p className="mp-read__privacy">{t('privacy')}</p>
    </section>
  );
}

/* ------------------------------------------------------------------ reading */

/** §4.2: after 10 s typing is offered beside Cancel (the reading itself stops at 15 s). */
const SLOW_MS = 10_000;

function ReadingView({
  t,
  titleRef,
  photo,
  onCancel,
  onType,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  photo: Photo;
  onCancel(): void;
  onType(): void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <section className="mp-read__reading" data-testid="read-reading" aria-busy="true">
      <div className="mp-read__still">
        {photo.url && <img src={photo.url} alt="" />}
        <div className="mp-read__overlay">
          <span className="mp-read__spinner mp-read__spinner--light" aria-hidden="true" />
          <h2 ref={titleRef} tabIndex={-1} className="mp-read__working">
            {t('reading.working')}
          </h2>
          {slow && <p>{t('reading.slow')}</p>}
        </div>
      </div>
      <div className="mp-read__actions mp-read__actions--dark">
        <button type="button" className="mp-read__btn mp-read__btn--light" onClick={onCancel} data-testid="read-cancel">
          {t('reading.cancel')}
        </button>
        {slow && (
          <button type="button" className="mp-read__link" onClick={onType} data-testid="read-type">
            {t('typeInstead')}
          </button>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ result (artboard 52) */

function sizeText(amount: number, unit: 'g' | 'ml', system: UnitSystem): string {
  return unit === 'g' ? massText(amount, system) : volumeText(amount, system);
}

export function ResultView({
  t,
  titleRef,
  draft,
  role,
  system,
  photo,
  read,
  choice,
  onChoice,
  onUse,
  onPhotoNet,
  onType,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  draft: LabelDraft;
  role: CheckRole;
  system: UnitSystem;
  photo: Photo;
  read: LabelRead;
  choice: ReadChoice;
  onChoice(choice: ReadChoice): void;
  onUse(): void;
  onPhotoNet(): void;
  onType(field: LabelField): void;
}) {
  const [editing, setEditing] = useState<LabelField | null>(null);
  const marks = useMemo(() => readMarks(read, role), [read, role]);
  const letterOf = (field: LabelField) => marks.find((m) => m.field === field)?.letter ?? null;
  const preview = applyRead(draft, choice, role);
  const energy = role === 'food' ? choice.energy : null;
  const size = choice.size;
  const multi = read.size && read.size.count > 1 ? read.size : null;

  const energyValue = energy
    ? energy.kind === 'per100'
      ? t('result.per100', { kcal: formatNumber(energy.kcal, { maximumFractionDigits: 1 }), basis: unitSymbol(energy.basis ?? size?.unit ?? 'g') })
      : t('result.perPack', { kcal: formatNumber(energy.kcal) })
    : null;
  const sizeValue = size ? sizeText(size.amount, size.unit, system) : null;

  const wasEnergy =
    role === 'food' && (draft.kcalPer100 !== null || draft.kcalPerUnit !== null)
      ? draft.kcalPer100 !== null
        ? t('result.per100', { kcal: formatNumber(draft.kcalPer100, { maximumFractionDigits: 1 }), basis: unitSymbol(draft.kcalBasis ?? 'g') })
        : t('result.perPack', { kcal: formatNumber(draft.kcalPerUnit as number) })
      : null;
  const draftSize = draft.massG !== null ? sizeText(draft.massG, 'g', system) : draft.volumeMl !== null ? sizeText(draft.volumeMl, 'ml', system) : null;

  const state = (field: LabelField): { clear: boolean; reason: ReadReason | null; kj: number | null; edited: boolean } => {
    if (field === 'energy') {
      const e = read.energy;
      const edited = energy?.source === 'user';
      return { clear: !edited && !!e?.clear, reason: edited ? null : (e?.reason ?? null), kj: e?.kj ?? null, edited };
    }
    const s = read.size;
    const edited = size?.source === 'user';
    return { clear: !edited && !!s?.clear, reason: edited ? null : (s?.reason ?? null), kj: null, edited };
  };
  const confidenceText = (field: LabelField) => {
    const s = state(field);
    if (s.edited) return t('result.edited');
    if (s.clear) return s.kj !== null ? t('result.clearKj', { kj: formatNumber(s.kj) }) : t('result.clear');
    return `${t('result.check')}. ${s.reason ? t(`result.reason.${s.reason}`) : ''}`;
  };

  const counted =
    role === 'food'
      ? unitKcal(preview) !== null
        ? t('result.counts', { value: kcalText(unitKcal(preview) as number) })
        : null
      : role === 'water'
        ? preview.volumeMl !== null
          ? t('result.counts', { value: volumeText(preview.volumeMl, system) })
          : null
        : preview.massG !== null
          ? t('result.counts', { value: massText(preview.massG, system) })
          : null;

  const photoAlt = marks.length
    ? t('result.photo', {
        marks: marks.map((m) => t('result.mark', { letter: m.letter, value: m.field === 'energy' ? energyValue ?? '' : sizeValue ?? '' })).join(' '),
      })
    : t('result.photoNone');

  const row = (field: LabelField) => {
    const value = field === 'energy' ? energyValue : sizeValue;
    const label = field === 'energy' ? t('result.energy') : t('result.size');
    const letter = letterOf(field);
    const was = field === 'energy' ? wasEnergy : draftSize;
    if (editing === field) {
      return (
        <RowEdit
          key={field}
          t={t}
          field={field}
          role={role}
          choice={choice}
          onCancel={() => setEditing(null)}
          onDone={(next) => {
            setEditing(null);
            onChoice(next);
          }}
        />
      );
    }
    if (value === null) {
      return (
        <div key={field} className="mp-read__res mp-read__res--none" data-testid={`read-row-${field}`}>
          <span className="mp-read__res-g">
            <span className="mp-read__res-l">{label}</span>
            <span className="mp-read__res-none">{t('result.notFound')}</span>
          </span>
          <span className="mp-read__res-acts">
            <button type="button" className="mp-read__chip" onClick={() => onType(field)} data-testid={`read-type-${field}`}>
              {t('result.typeIt')}
            </button>
            {field === 'size' && (
              <button type="button" className="mp-read__chip" onClick={onPhotoNet} data-testid="read-photo-net">
                {ICON.camera}
                {t('result.photoNet')}
              </button>
            )}
          </span>
        </div>
      );
    }
    const s = state(field);
    return (
      <button
        key={field}
        type="button"
        className="mp-read__res"
        onClick={() => setEditing(field)}
        aria-label={`${letter ? `${letter}. ` : ''}${t('result.rowA11y', { field: label, value, state: confidenceText(field) })}`}
        data-testid={`read-row-${field}`}
        data-clear={s.clear ? 'true' : 'false'}
      >
        {letter && (
          <span className="mp-read__tag" aria-hidden="true">
            {letter}
          </span>
        )}
        <span className="mp-read__res-g">
          <span className="mp-read__res-l">{label}</span>
          <span className="mp-read__res-v">{value}</span>
          {s.clear || s.edited ? (
            <span className="mp-read__cf">
              {ICON.tick}
              {confidenceText(field)}
            </span>
          ) : (
            <span className="mp-read__cf mp-read__cf--check">
              <span className="mp-read__badge-check">
                {ICON.info}
                {t('result.check')}
              </span>
              {s.reason && <span className="mp-read__d">{t(`result.reason.${s.reason}`)}</span>}
            </span>
          )}
          {was !== null && was !== value && <span className="mp-read__d">{t('result.was', { value: was })}</span>}
        </span>
        <span className="mp-read__pen">{ICON.pen}</span>
      </button>
    );
  };

  return (
    <section className="mp-read__page" data-testid="read-result">
      <div className="mp-read__photo" role="img" aria-label={photoAlt}>
        {photo.url && <img src={photo.url} alt="" />}
        {marks.map((m) => (
          <span
            key={m.letter}
            className={`mp-read__mark${state(m.field).clear ? '' : ' mp-read__mark--check'}`}
            style={markStyle(m.box, photo.canvas.width || 1, photo.canvas.height || 1)}
            aria-hidden="true"
          >
            <i>{m.letter}</i>
          </span>
        ))}
      </div>
      <h2 ref={titleRef} tabIndex={-1} className="mp-read__h mp-read__h--result">
        {t('result.title')}
      </h2>
      <section className="mp-read__card" aria-label={t('result.a11y')}>
        {role === 'food' && row('energy')}
        {row('size')}
        {multi && size && (
          <fieldset className="mp-read__pack" data-testid="read-pack">
            <legend>{t('result.pack.title', { n: multi.count })}</legend>
            {(['single', 'whole'] as const).map((k) => {
              const each = sizeText(multi.amount, multi.unit, system);
              const total = sizeText(multi.amount * multi.count, multi.unit, system);
              const on = k === 'single' ? choice.packCount !== null : choice.packCount === null;
              return (
                <label key={k} className={`mp-read__opt${on ? ' on' : ''}`}>
                  <input
                    type="radio"
                    name="mp-read-pack"
                    checked={on}
                    onChange={() =>
                      onChoice({
                        ...choice,
                        packCount: k === 'single' ? multi.count : null,
                        size: { ...size, amount: k === 'single' ? multi.amount : multi.amount * multi.count },
                      })
                    }
                    data-testid={`read-pack-${k}`}
                  />
                  {k === 'single' ? t('result.pack.single', { each }) : t('result.pack.whole', { total })}
                </label>
              );
            })}
          </fieldset>
        )}
        {counted && (
          <div className="mp-read__sum" role="status" data-testid="read-sum">
            {counted}
          </div>
        )}
      </section>
      <div className="mp-read__actions">
        <button type="button" className="mp-read__btn" onClick={onUse} data-testid="read-use">
          {t('result.use')}
        </button>
        <p className="mp-read__d mp-read__center-text">{t('result.deleted')}</p>
      </div>
    </section>
  );
}

function markStyle(box: OcrBox, width: number, height: number) {
  const pad = 2;
  const pct = (v: number, of: number) => `${Math.max(0, Math.min(100, (v / of) * 100))}%`;
  return {
    left: pct(box.x - pad, width),
    top: pct(box.y - pad, height),
    width: pct(box.w + pad * 2, width),
    height: pct(box.h + pad * 2, height),
  };
}

function RowEdit({
  t,
  field,
  role,
  choice,
  onDone,
  onCancel,
}: {
  t: Tf;
  field: LabelField;
  role: CheckRole;
  choice: ReadChoice;
  onDone(next: ReadChoice): void;
  onCancel(): void;
}) {
  const id = useId();
  const energy = choice.energy;
  const size = choice.size;
  const basis = energy?.basis ?? size?.unit ?? 'g';
  const [text, setText] = useState(() =>
    field === 'energy'
      ? energy
        ? formatNumber(energy.kcal, { maximumFractionDigits: 1, useGrouping: false })
        : ''
      : size
        ? size.amount >= 1000
          ? `${formatNumber(size.amount / 1000, { maximumFractionDigits: 3, useGrouping: false })} ${unitSymbol(size.unit === 'g' ? 'kg' : 'L')}`
          : `${formatNumber(size.amount, { useGrouping: false })} ${unitSymbol(size.unit)}`
        : '',
  );
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (field === 'energy') {
      const kcal = parseEnergyInput(text);
      if (kcal === null) return setError(true);
      onDone({
        ...choice,
        energy: { kind: energy?.kind ?? 'per100', kcal, basis: energy?.basis ?? null, kj: null, source: 'user' },
      });
      return;
    }
    const parsed = parseSizeInput(text, role, size ? (size.amount >= 1000 ? (size.unit === 'g' ? 'kg' : 'L') : size.unit) : null);
    if (!parsed) return setError(true);
    const amount = parsed.massG ?? parsed.volumeMl;
    if (amount === null || amount === undefined) return setError(true);
    onDone({
      ...choice,
      size: { amount, unit: parsed.massG !== null ? 'g' : 'ml', source: 'user', drained: size?.drained ?? null },
      packCount: null,
    });
  };

  return (
    <form className="mp-read__edit" onSubmit={submit} noValidate data-testid={`read-edit-${field}`}>
      <label htmlFor={id} className="mp-read__res-l">
        {field === 'energy'
          ? energy?.kind === 'pack'
            ? t('result.edit.energyPack')
            : t('result.edit.energy', { basis: unitSymbol(basis) })
          : t('result.edit.size')}
      </label>
      <input
        ref={input}
        id={id}
        type="text"
        inputMode={field === 'energy' ? 'decimal' : 'text'}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCancel();
          }
        }}
        aria-invalid={error || undefined}
        data-testid={`read-input-${field}`}
      />
      {error && (
        <p className="mp-read__note" role="alert">
          {field === 'energy' ? t('result.edit.errorEnergy') : t('result.edit.errorSize')}
        </p>
      )}
      <button type="submit" className="mp-read__btn mp-read__btn--small" data-testid={`read-done-${field}`}>
        {t('result.edit.done')}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ could not read (artboard 53) */

export function FailedView({
  t,
  titleRef,
  why,
  onRetry,
  onType,
  onSkip,
  onOtherScript,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  why: FailedWhy;
  onRetry(): void;
  onType(): void;
  onSkip?: () => void;
  onOtherScript(): void;
}) {
  return (
    <section className="mp-read__page" data-testid="read-failed" data-why={why}>
      <div className="mp-read__lead">
        <span className="mp-read__badge mp-read__badge--quiet">{ICON.noRead}</span>
        <h2 ref={titleRef} tabIndex={-1} className="mp-read__h">
          {t('failed.title')}
        </h2>
        <p className="mp-read__p">{t(`failed.body.${why}`)}</p>
      </div>
      <h3 className="mp-read__sec">{t('failed.helpTitle')}</h3>
      <ul className="mp-read__group">
        {(['closer', 'light', 'side'] as const).map((k) => (
          <li key={k} className="mp-read__row">
            <span className="mp-read__ic">{ICON[k]}</span>
            <span>
              <span className="mp-read__t">{t(`failed.${k}.title`)}</span>
              <span className="mp-read__d">{t(`failed.${k}.line`)}</span>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="mp-read__link mp-read__link--pine" onClick={onOtherScript} data-testid="read-other-script">
        {t('failed.otherScript')}
      </button>
      <div className="mp-read__actions">
        <button type="button" className="mp-read__btn" onClick={onRetry} data-testid="read-retry">
          {ICON.camera}
          {t('failed.retry')}
        </button>
        <button type="button" className="mp-read__btn mp-read__btn--tonal" onClick={onType} data-testid="read-type">
          {t('typeInstead')}
        </button>
        {onSkip && (
          <button type="button" className="mp-read__btn mp-read__btn--text" onClick={onSkip} data-testid="read-skip">
            {t('failed.skip')}
          </button>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ "The label uses another alphabet" */

function ScriptView({
  t,
  titleRef,
  current,
  appLanguage,
  vision,
  onPick,
}: {
  t: Tf;
  titleRef: RefObject<HTMLHeadingElement>;
  current: readonly OcrLang[];
  appLanguage: Language;
  /** iPhone: Apple Vision has every alphabet it can read built in; nothing to download. */
  vision: boolean;
  onPick(script: LabelScript): void;
}) {
  return (
    <section className="mp-read__page" data-testid="read-script">
      <div className="mp-read__lead">
        <h2 ref={titleRef} tabIndex={-1} className="mp-read__h">
          {t('script.title')}
        </h2>
        <p className="mp-read__p">{t(vision ? 'script.bodyVision' : 'script.body')}</p>
      </div>
      <div className="mp-read__group" role="group" aria-label={t('script.title')}>
        {LABEL_SCRIPTS.map((script) => {
          const on = languagesForScript(script, appLanguage).join() === current.join();
          return (
            <button
              key={script}
              type="button"
              className={`mp-read__row mp-read__pick${on ? ' on' : ''}`}
              aria-pressed={on}
              onClick={() => onPick(script)}
              data-testid={`read-script-${script}`}
            >
              <span className="mp-read__t">{t(`script.${script}`)}</span>
              <span className="mp-read__sample" lang={script === 'cyrillic' ? 'ru' : script === 'japanese' ? 'ja' : script === 'chinese' ? 'zh-Hans' : 'en'}>
                {SCRIPT_SAMPLE[script]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** What each alphabet looks like on a label (never translated). */
const SCRIPT_SAMPLE: Record<LabelScript, string> = {
  latin: 'Energia · Energy',
  cyrillic: 'Энергия',
  japanese: 'エネルギー',
  chinese: '能量',
};
