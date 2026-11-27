// SPDX-License-Identifier: GPL-3.0-only
// The Scan screen body (docs/architecture.md 10.1, 16.2 O2, 16.3 R1-R3, 16.4 E1, 9.6; artboards
// Scan, Scan-Android, Scan-Camera-Denied). Dark in both themes. On a read barcode it calls
// `onDetected` (ScanPage opens the add flow with it).
import {
  IonActionSheet,
  IonButton,
  IonButtons,
  IonHeader,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Barcode } from '../../../domain/types';
import type { ScannerError, ScanSession } from '../../../services/scanner/types';
import { useOnline } from '../../hooks/useOnline';
import { useServices } from '../../hooks/useServices';
import { pickerOrder } from '../../../domain/essentialsPicker';
import { formatList } from '../../../i18n/format';
import { useEssentials } from '../../hooks/useReadiness';
import type { AppMode } from '../../theme/mode';
import { ManualEntryForm } from './ManualEntryForm';
import { ScanIcon, ViewfinderCorners } from './ScanIcons';
import './noBarcode.css';

export interface ScanDetection {
  barcode: Barcode;
  /** zxing format name for a camera read; `manual` for a typed number. */
  format: string;
  source: 'camera' | 'manual';
  /** False only for a typed number accepted with "Use it anyway". */
  checkDigitValid: boolean;
}

/** `essential`: the essentials picker (docs/design/add-essentials.md E 3 entry 2). */
export type NoBarcodeKind = 'item' | 'waterContainer' | 'essential';

export interface ScanCallbacks {
  /** A barcode was read or typed. Scanning stays paused until `resume` is called. */
  onDetected?: (detection: ScanDetection, resume: () => void) => void;
  /** "Add without barcode" was answered. */
  onAddWithoutBarcode?: (kind: NoBarcodeKind) => void;
  /** md only: the close button of the full-screen page. */
  onClose?: () => void;
}

export interface ScanScreenProps extends ScanCallbacks {
  /** False while the page is not on screen: the camera is released. */
  active: boolean;
  mode: AppMode;
}

type CameraState =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'scanning'; session: ScanSession }
  | { kind: 'error'; error: ScannerError };

type EngineState = 'loading' | 'ready' | 'failed';

const ERROR_TEXT: Record<
  Exclude<ScannerError, 'permissionDenied'>,
  { title: string; body: string }
> = {
  noCamera: { title: 'noCamera.title', body: 'noCamera.body' },
  cameraInUse: { title: 'cameraInUse.title', body: 'cameraInUse.body' },
  engineFailed: { title: 'engineFailed.title', body: 'engineFailed.body' },
} as const;

export function ScanScreen({
  active,
  mode,
  onDetected,
  onAddWithoutBarcode,
  onClose,
}: ScanScreenProps) {
  const { t } = useTranslation('scan');
  const { t: tc } = useTranslation('common');
  const { t: tp } = useTranslation('presets');
  const essentials = useEssentials();
  const { scanner, platform } = useServices();
  const online = useOnline();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<CameraState>({ kind: 'idle' });
  const [engine, setEngine] = useState<EngineState>('loading');
  const [foreground, setForeground] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [result, setResult] = useState<ScanDetection | null>(null);
  const [torchOn, setTorchOn] = useState(false);

  const running = active && foreground;
  const session = camera.kind === 'scanning' ? camera.session : null;

  // Rule 2: the engine is loaded on the first visit to Scan.
  useEffect(() => {
    let cancelled = false;
    scanner.preload().then(
      () => !cancelled && setEngine('ready'),
      () => !cancelled && setEngine('failed'),
    );
    return () => {
      cancelled = true;
    };
  }, [scanner]);

  // Rule 10: the camera is released when the app goes to the background; back in front, it is
  // asked for again (which also picks up a permission turned on in Settings meanwhile).
  useEffect(() => {
    const offPause = platform.onPause(() => setForeground(false));
    const offResume = platform.onResume(() => {
      setForeground(true);
      setAttempt((n) => n + 1);
    });
    return () => {
      offPause();
      offResume();
    };
  }, [platform]);

  const deliver = useCallback(
    (detection: ScanDetection) => {
      setResult(detection);
      const resume = () => setResult(null);
      onDetected?.(detection, resume);
    },
    [onDetected],
  );

  // Open the camera while the screen is on screen and in front; release it otherwise.
  useEffect(() => {
    if (!running) {
      setCamera({ kind: 'idle' });
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let current: ScanSession | null = null;
    let offDetect: (() => void) | null = null;
    setCamera({ kind: 'starting' });
    void (async () => {
      const permission = await scanner.checkPermission();
      if (cancelled) return;
      if (permission === 'denied') {
        setCamera({ kind: 'error', error: 'permissionDenied' });
        return;
      }
      if (permission === 'unavailable') {
        setCamera({ kind: 'error', error: 'noCamera' });
        return;
      }
      // R1: when not yet asked, the system prompt appears over the viewfinder now.
      const started = await scanner.start(video);
      if (!started.ok) {
        if (!cancelled) setCamera({ kind: 'error', error: started.error });
        return;
      }
      if (cancelled) {
        started.session.stop();
        return;
      }
      current = started.session;
      offDetect = current.onDetect((barcode, format) =>
        deliver({ barcode, format, source: 'camera', checkDigitValid: true }),
      );
      setTorchOn(false);
      setCamera({ kind: 'scanning', session: current });
    })();
    return () => {
      cancelled = true;
      offDetect?.();
      current?.stop();
    };
  }, [running, attempt, scanner, deliver]);

  // Rule 6: no decoding while a sheet or a result is open.
  const held = manualOpen || sheetOpen || result !== null;
  useEffect(() => {
    if (!session) return;
    if (held) session.pause();
    else session.resume();
  }, [session, held]);

  const toggleTorch = async () => {
    if (!session) return;
    const next = !torchOn;
    if (await session.setTorch(next)) setTorchOn(next);
  };

  const submitManual = (barcode: Barcode, checkDigitValid: boolean) => {
    setManualOpen(false);
    deliver({ barcode, format: 'manual', source: 'manual', checkDigitValid });
  };

  const error = camera.kind === 'error' ? camera.error : null;
  const torchVisible = !error && session?.torchAvailable === true;
  const ios = mode === 'ios';

  const torchButton = torchVisible ? (
    <button
      type="button"
      className={ios ? 'mp-scan__torch' : 'mp-scan__icon-btn'}
      aria-label={t(torchOn ? 'torch.off.a11y' : 'torch.on.a11y')}
      aria-pressed={torchOn}
      onClick={() => void toggleTorch()}
      data-testid="scan-torch"
    >
      <ScanIcon name="torch" />
    </button>
  ) : null;

  const manualButton = (variant: 'light' | 'outline' | 'tonal') => (
    <button
      type="button"
      className={`mp-scan__action mp-scan__action--${variant}`}
      onClick={() => setManualOpen(true)}
      data-testid="scan-manual"
    >
      <ScanIcon name="keyboard" size={20} />
      <span>{t(ios || variant === 'outline' ? 'manual.button' : 'manual.buttonMd')}</span>
    </button>
  );

  // "An essential from your checklist", and on a second line what is still to add.
  const essentialsChoice = (() => {
    if (!essentials || !essentials.statuses.some((s) => s.item.rule.kind === 'linkedProducts')) return null;
    const unmet = pickerOrder(essentials.statuses);
    const sub =
      unmet.length === 0
        ? t('noBarcode.essentialDone', { count: essentials.total })
        : t('noBarcode.essentialLeft', {
            count: unmet.length,
            items: formatList(
              unmet.slice(0, 3).map((s) => (tp as unknown as (k: string) => string)(s.item.labelKey)),
              'enumeration',
            ),
          });
    return `${t('noBarcode.essential')}\n${sub}`;
  })();

  const noBarcodeButton = (
    <button
      type="button"
      className="mp-scan__link"
      onClick={() => setSheetOpen(true)}
      data-testid="scan-no-barcode"
    >
      {t('noBarcode.button')}
    </button>
  );

  return (
    <div
      className={`mp-scan mp-scan--${mode}`}
      data-engine={engine}
      data-camera={camera.kind === 'error' ? camera.error : camera.kind}
    >
      <header className="mp-scan__bar">
        {!ios && onClose && (
          <button
            type="button"
            className="mp-scan__icon-btn"
            aria-label={t('close.a11y')}
            onClick={onClose}
          >
            <ScanIcon name="close" />
          </button>
        )}
        <h1 className="mp-scan__title">{t(ios ? 'title' : 'titleMd')}</h1>
        {ios && !online && (
          <span
            className="mp-scan__chip"
            role="status"
            aria-label={t('offline.a11y')}
            data-testid="scan-offline-chip"
          >
            <span aria-hidden="true">
              <ScanIcon name="cloudOff" size={15} />
              {t('offline.chip')}
            </span>
          </span>
        )}
        {!ios && torchButton}
      </header>

      {error && (
        <section className="mp-scan__blocked" data-testid={`scan-error-${error}`}>
          <span className="mp-scan__blocked-icon">
            <ScanIcon name="cameraOff" size={34} />
          </span>
          {error === 'permissionDenied' ? (
            <>
              <h2>{t('denied.title')}</h2>
              <p>{t('denied.why')}</p>
              <p>
                {t(
                  platform.capabilities.openAppSettings
                    ? 'denied.howSettings'
                    : 'denied.howBrowser',
                )}
              </p>
            </>
          ) : (
            <>
              <h2>{t(ERROR_TEXT[error].title as 'noCamera.title')}</h2>
              <p>{t(ERROR_TEXT[error].body as 'noCamera.body')}</p>
            </>
          )}
        </section>
      )}
      {/* One video element for the life of the screen, hidden while an error is shown. */}
      <section className="mp-scan__live" hidden={error !== null}>
        <video
          ref={videoRef}
          className="mp-scan__video"
          playsInline
          muted
          autoPlay
          aria-hidden="true"
          data-testid="scan-video"
        />
        <div className="mp-scan__frame" role="img" aria-label={t('viewfinder.a11y')}>
          <ViewfinderCorners />
          <span className="mp-scan__line" aria-hidden="true" />
        </div>
        <div className="mp-scan__hint">
          <p className="mp-scan__hint-title">{t('hint.title')}</p>
          <p className="mp-scan__hint-body">{t('hint.body')}</p>
        </div>
      </section>

      {!online && !error && (
        <div className="mp-scan__offline" data-testid="scan-offline-card">
          <ScanIcon name="cloudOff" size={20} />
          <p>{t(ios ? 'offline.card' : 'offline.cardMd')}</p>
        </div>
      )}

      {result && !onDetected && (
        <div className="mp-scan__result" role="status" data-testid="scan-result">
          <p>{t('result.read', { barcode: result.barcode })}</p>
          <button type="button" className="mp-scan__result-btn" onClick={() => setResult(null)}>
            {t('result.scanAgain')}
          </button>
        </div>
      )}

      <footer className="mp-scan__actions">
        {error ? (
          <>
            {error === 'permissionDenied' && platform.capabilities.openAppSettings && (
              <button
                type="button"
                className="mp-scan__action mp-scan__action--light"
                onClick={() => void platform.openAppSettings()}
                data-testid="scan-open-settings"
              >
                <span>{t('denied.openSettings')}</span>
              </button>
            )}
            {manualButton('outline')}
          </>
        ) : ios ? (
          <div className="mp-scan__row">
            {torchButton}
            {manualButton('light')}
          </div>
        ) : (
          manualButton('tonal')
        )}
        {noBarcodeButton}
      </footer>

      <IonModal
        isOpen={manualOpen}
        onDidDismiss={() => setManualOpen(false)}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        className="mp-manual-modal"
      >
        <IonHeader>
          <IonToolbar>
            <IonButtons slot="start">
              <IonButton onClick={() => setManualOpen(false)}>{tc('actions.cancel')}</IonButton>
            </IonButtons>
            <IonTitle>{t('manual.title')}</IonTitle>
          </IonToolbar>
        </IonHeader>
        <div className="mp-manual-modal__body">
          {manualOpen && <ManualEntryForm onSubmit={submitManual} autoFocus />}
        </div>
      </IonModal>

      <IonActionSheet
        isOpen={sheetOpen}
        header={t('noBarcode.sheetTitle')}
        onDidDismiss={() => setSheetOpen(false)}
        buttons={[
          {
            text: t('noBarcode.item'),
            handler: () => onAddWithoutBarcode?.('item'),
            htmlAttributes: { 'data-testid': 'no-barcode-item' },
          },
          {
            text: t('noBarcode.water'),
            handler: () => onAddWithoutBarcode?.('waterContainer'),
            htmlAttributes: { 'data-testid': 'no-barcode-water' },
          },
          // add-essentials.md E 3 entry 2: shown while the checklist has a line the flow can fill.
          ...(essentialsChoice
            ? [
                {
                  text: essentialsChoice,
                  cssClass: 'mp-scan-sheet-two-lines',
                  handler: () => onAddWithoutBarcode?.('essential'),
                  htmlAttributes: { 'data-testid': 'no-barcode-essential' },
                },
              ]
            : []),
          { text: tc('actions.cancel'), role: 'cancel' },
        ]}
      />
    </div>
  );
}
