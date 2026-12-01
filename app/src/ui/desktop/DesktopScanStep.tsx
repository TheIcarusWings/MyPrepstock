// SPDX-License-Identifier: GPL-3.0-only
// The first step of the add dialog on desktop (docs/design/desktop-web.md §4.6 rule 2, artboard 42;
// owner decision 2). Left, primary: one barcode field, focused when the dialog opens; Enter submits
// and a pasted 8-, 12- or 13-digit code is taken at once (spaces and hyphens stripped). A USB or
// Bluetooth barcode scanner types the digits and Enter, so it needs no code. Right, optional: the
// webcam, off until the user turns it on, decoded by the same zxing-wasm scanner service as the phone
// (ADR-0003; nothing new is loaded, nothing from a CDN). The stream stops when the step is left, the
// dialog closes or the tab is hidden.
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { pickerOrder } from '../../domain/essentialsPicker';
import { formatList } from '../../i18n/format';
import { useEssentials } from '../hooks/useReadiness';
import { hasValidCheckDigit, normaliseBarcode } from '../../domain/barcode';
import type { Barcode } from '../../domain/types';
import type { ScannerError, ScanSession } from '../../services/scanner/types';
import { Icon } from '../components/Icon';
import { useServices } from '../hooks/useServices';
import { cameraWanted, setCameraWanted } from './prefs';

export interface DesktopScanStepProps {
  onBarcode(barcode: Barcode): void;
  onKind(kind: 'item' | 'water'): void;
  /** add-essentials.md E 3 entry 2: "An essential from your checklist" opens the picker. */
  onEssentials?: () => void;
  /** No camera: the dialog narrows to one column. */
  onCameraAvailable(available: boolean): void;
}

/** A pasted value taken at once (§4.6 rule 2): an EAN-8, UPC-A or EAN-13 with a valid check digit. */
export function pastedBarcode(text: string): Barcode | null {
  const code = normaliseBarcode(text);
  if (code === null || ![8, 12, 13].includes(code.length) || !hasValidCheckDigit(code)) return null;
  return code;
}

type Camera =
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'on'; session: ScanSession }
  | { kind: 'error'; error: ScannerError };

async function hasVideoInput(): Promise<boolean> {
  try {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    if (!navigator.mediaDevices.enumerateDevices) return true;
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some((d) => d.kind === 'videoinput');
  } catch {
    return false;
  }
}

export function DesktopScanStep({ onBarcode, onKind, onEssentials, onCameraAvailable }: DesktopScanStepProps) {
  const { t } = useTranslation('desktop');
  const { t: ts } = useTranslation('scan');
  const { t: tp } = useTranslation('presets');
  const essentials = useEssentials();
  const hasLines = essentials?.statuses.some((s) => s.item.rule.kind === 'linkedProducts') ?? false;
  const unmet = essentials ? pickerOrder(essentials.statuses) : [];
  const { scanner } = useServices();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<{ anyway: Barcode | null } | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [camera, setCamera] = useState<Camera>({ kind: 'off' });
  const [wanted, setWanted] = useState(cameraWanted);
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const delivered = useRef(false);

  const deliver = useCallback(
    (code: Barcode) => {
      if (delivered.current) return;
      delivered.current = true;
      onBarcode(code);
    },
    [onBarcode],
  );

  // The field has focus first (owner decision 2). IonModal moves focus into the dialog after it
  // presents, so focus is set again once it is up.
  useEffect(() => {
    const focus = () => input.current?.focus({ preventScroll: true });
    focus();
    const timers = [60, 250, 500].map((ms) => window.setTimeout(focus, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void hasVideoInput().then((has) => {
      if (cancelled) return;
      setAvailable(has);
      onCameraAvailable(has);
    });
    return () => {
      cancelled = true;
    };
  }, [onCameraAvailable]);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // The camera runs while it is wanted, there is one, and the tab is visible.
  const running = wanted && available === true && visible;
  useEffect(() => {
    if (!running || !video.current) return undefined;
    let cancelled = false;
    let session: ScanSession | null = null;
    let offDetect: (() => void) | null = null;
    setCamera({ kind: 'starting' });
    void (async () => {
      try {
        await scanner.preload();
      } catch {
        if (!cancelled) setCamera({ kind: 'error', error: 'engineFailed' });
        return;
      }
      if (cancelled || !video.current) return;
      const result = await scanner.start(video.current);
      if (cancelled) {
        if (result.ok) result.session.stop();
        return;
      }
      if (!result.ok) {
        setCamera({ kind: 'error', error: result.error });
        return;
      }
      session = result.session;
      offDetect = session.onDetect((barcode) => {
        setValue(barcode);
        deliver(barcode);
      });
      setCamera({ kind: 'on', session });
    })();
    return () => {
      cancelled = true;
      offDetect?.();
      session?.stop();
      setCamera({ kind: 'off' });
    };
  }, [running, scanner, deliver]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const code = normaliseBarcode(value);
    if (code !== null && hasValidCheckDigit(code)) {
      deliver(code);
      return;
    }
    setError({ anyway: code });
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const code = pastedBarcode(event.clipboardData.getData('text'));
    if (code === null) return;
    event.preventDefault();
    setValue(code);
    setError(null);
    deliver(code);
  };

  const toggleCamera = () => {
    const next = !wanted;
    setWanted(next);
    setCameraWanted(next);
  };

  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const denied = camera.kind === 'error' && camera.error === 'permissionDenied';

  return (
    <div className={`mp-dscan${available === false ? ' mp-dscan--single' : ''}`} data-testid="desktop-scan-step">
      <section className="mp-dscan__col" aria-labelledby={`${id}-type`}>
        <h3 className="mp-dscan__title" id={`${id}-type`}>
          {t('add.barcodeTitle')}
        </h3>
        <form className="mp-dscan__form" onSubmit={submit} noValidate>
          <input
            ref={input}
            className="mp-dscan__input mp-num"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={24}
            aria-label={ts('manual.label')}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${errorId} ${helpId}` : helpId}
            value={value}
            onPaste={onPaste}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            data-testid="desktop-barcode"
          />
          <p className="mp-dscan__help" id={helpId}>
            {t('add.barcodeHelp')}
          </p>
          {error && (
            <p className="mp-dscan__error" id={errorId} role="alert" data-testid="desktop-barcode-error">
              {ts('manual.error')}
            </p>
          )}
          <button type="submit" className="mp-desk-btn mp-desk-btn--primary mp-dscan__go" disabled={value.trim() === ''}>
            {t('add.lookUp')}
            <kbd className="mp-key" aria-hidden="true">
              Enter
            </kbd>
          </button>
          {error?.anyway && (
            <button
              type="button"
              className="mp-desk-btn mp-desk-btn--text"
              onClick={() => error.anyway && deliver(error.anyway)}
              data-testid="desktop-use-anyway"
            >
              {ts('manual.useAnyway')}
            </button>
          )}
        </form>
        <div className="mp-desk-list">
          <button type="button" className="mp-desk-list__row" onClick={() => onKind('item')} data-testid="desktop-add-item">
            <span className="mp-desk-list__ic" aria-hidden="true">
              <Icon name="clipboard" size={18} />
            </span>
            <span>{ts('noBarcode.button')}</span>
          </button>
          <button type="button" className="mp-desk-list__row" onClick={() => onKind('water')} data-testid="desktop-add-water">
            <span className="mp-desk-list__ic" aria-hidden="true">
              <Icon name="tank" size={18} />
            </span>
            <span>{ts('noBarcode.water')}</span>
          </button>
          {onEssentials && hasLines && essentials && (
            <button type="button" className="mp-desk-list__row" onClick={onEssentials} data-testid="desktop-add-essential">
              <span className="mp-desk-list__ic" aria-hidden="true">
                <Icon name="firstAid" size={18} />
              </span>
              <span className="mp-desk-list__two">
                <span>{ts('noBarcode.essential')}</span>
                <span className="mp-desk-list__sub">
                  {unmet.length === 0
                    ? ts('noBarcode.essentialDone', { count: essentials.total })
                    : ts('noBarcode.essentialLeft', {
                        count: unmet.length,
                        items: formatList(
                          unmet.slice(0, 3).map((s) => (tp as unknown as (k: string) => string)(s.item.labelKey)),
                          'enumeration',
                        ),
                      })}
                </span>
              </span>
            </button>
          )}
        </div>
      </section>

      {available === false ? (
        <p className="mp-dscan__nocam" data-testid="desktop-no-camera">
          {t('add.noCamera')}
        </p>
      ) : (
        <section className="mp-dscan__col" aria-labelledby={`${id}-cam`} data-testid="desktop-camera">
          <div className="mp-dscan__camhead">
            <h3 className="mp-dscan__title" id={`${id}-cam`}>
              {t('add.cameraTitle')}
            </h3>
            <button
              type="button"
              className="mp-desk-btn"
              aria-pressed={wanted}
              onClick={toggleCamera}
              data-testid="desktop-camera-toggle"
            >
              {wanted ? t('add.cameraOff') : t('add.cameraOn')}
            </button>
          </div>
          <div
            className={`mp-dscan__preview${wanted ? ' mp-dscan__preview--on' : ''}`}
            role="img"
            aria-label={t('add.preview')}
          >
            <video ref={video} className="mp-dscan__video" muted playsInline aria-hidden="true" />
            {wanted && camera.kind === 'starting' && (
              <span className="mp-dscan__skeleton" data-testid="desktop-camera-starting">
                {t('add.cameraStarting')}
              </span>
            )}
            {camera.kind === 'on' && <span className="mp-dscan__line" aria-hidden="true" />}
            {!wanted && (
              <span className="mp-dscan__off" aria-hidden="true">
                <Icon name="scan" size={40} />
              </span>
            )}
          </div>
          {denied ? (
            <div className="mp-dscan__denied" role="alert" data-testid="desktop-camera-denied">
              <p className="mp-dscan__title">{ts('denied.title')}</p>
              <p className="mp-dscan__help">{ts('denied.howBrowser')}</p>
            </div>
          ) : camera.kind === 'error' ? (
            <p className="mp-dscan__help" role="alert">
              {ts(`${camera.error === 'permissionDenied' ? 'noCamera' : camera.error}.body`)}
            </p>
          ) : (
            <p className="mp-dscan__help">{t('add.cameraNote')}</p>
          )}
        </section>
      )}
    </div>
  );
}
