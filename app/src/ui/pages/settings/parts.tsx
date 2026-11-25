// SPDX-License-Identifier: GPL-3.0-only
// The pieces every Settings page is made of (artboards Settings, Settings-Android, Reminders): the
// page frame, section titles, list rows, the switch, and the dialogs (sheet and alert). List and
// section styles are the ones of onboarding.css (`mp-onb-*`), which already follow the kit in both
// modes; settings.css adds what only Settings draws.
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../routes';
import { useServices } from '../../hooks/useServices';
import { getAppMode } from '../../theme/mode';
import { BackGlyph, ChevronGlyph } from '../onboarding/icons';
import { SettingsIcon, type SettingsIconName } from './icons';
import '../onboarding/onboarding.css';
import './settings.css';
import { useBackClose } from '../../hooks/useBackClose';

/** Opens a link in the system browser (§10.8 rule 5). */
export function useOpenExternal(): (url: string) => void {
  const { platform } = useServices();
  return (url) => void platform.openExternal(url);
}

export function SettingsFrame({
  testId,
  title,
  back = false,
  overlay,
  children,
}: {
  testId: string;
  title: string;
  /** A sub-page: shows Back. */
  back?: boolean;
  /** Rendered inside the page after the content (a toast). */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation(['settings', 'common']);
  const router = useIonRouter();
  const md = getAppMode() === 'md';
  const goBack = () =>
    router.canGoBack() ? router.goBack() : router.push(ROUTES.settings, 'back', 'replace');
  // iOS large title (T20): once the page's large title has scrolled under the navigation bar, the
  // bar shows the title, as iOS collapses a large title into the bar.
  const head = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const onScroll = (scrollTop: number) => {
    const height = head.current?.offsetHeight ?? 0;
    const next = height > 0 && scrollTop > height - 8;
    if (next !== collapsed) setCollapsed(next);
  };
  return (
    <IonPage data-testid={testId} className="mp-onb-page">
      <IonHeader className="ion-no-border" translucent={false}>
        <IonToolbar className="mp-onb-toolbar mp-set-toolbar">
          {back && (
            <IonButtons slot="start">
              <button
                type="button"
                className="mp-onb-nb"
                data-testid="settings-back"
                onClick={goBack}
              >
                <BackGlyph />
                <span className="mp-onb-nb__text">{t('settings:back')}</span>
              </button>
            </IonButtons>
          )}
          {md && (
            <IonTitle className="mp-set-bartitle">
              <h1>{title}</h1>
            </IonTitle>
          )}
          {!md && (
            <IonTitle
              className={`mp-set-smalltitle${collapsed ? ' mp-set-smalltitle--on' : ''}`}
              aria-hidden={!collapsed}
              data-testid="settings-bar-title"
              data-shown={collapsed}
            >
              {title}
            </IonTitle>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent
        className="mp-onb-content"
        scrollEvents={!md}
        onIonScroll={md ? undefined : (e) => onScroll(e.detail.scrollTop)}
      >
        <div className="mp-onb mp-set">
          {!md && (
            <div className="mp-onb-head mp-set-head" ref={head}>
              <h1 className="mp-onb-title">{title}</h1>
            </div>
          )}
          {children}
        </div>
      </IonContent>
      {overlay}
    </IonPage>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="mp-onb-sec">{title}</h2>
      {children}
    </>
  );
}

export function Group({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="mp-onb-grp" data-testid={testId}>
      {children}
    </div>
  );
}

export function Foot({
  children,
  center = false,
  testId,
}: {
  children: ReactNode;
  center?: boolean;
  testId?: string;
}) {
  return (
    <p className={center ? 'mp-onb-foot mp-set-center' : 'mp-onb-foot'} data-testid={testId}>
      {children}
    </p>
  );
}

export interface RowProps {
  /** iOS: a tinted square; Material: a bare icon. Rows without one are indented in Material. */
  icon?: SettingsIconName;
  title: string;
  /** A second line under the title. */
  detail?: ReactNode;
  /** iOS: right-aligned value. Material: becomes the second line when there is no `detail`. */
  value?: string;
  /** A control at the right end (a switch, a pill). */
  trailing?: ReactNode;
  /** Navigates inside the app (a chevron on iOS). */
  onClick?: () => void;
  /** Opens a link in the system browser (an "external" glyph). */
  href?: string;
  /** Destructive colour. */
  danger?: boolean;
  /** A single centred label, no chevron (Delete all data). */
  center?: boolean;
  testId?: string;
  /** Material: keep the second line even when a value is given (value shown on the right). */
  valueRight?: boolean;
}

/** One row of a grouped list, in the form the artboards draw it for the current mode. */
export function Row({
  icon,
  title,
  detail,
  value,
  trailing,
  onClick,
  href,
  danger = false,
  center = false,
  testId,
  valueRight = false,
}: RowProps) {
  const open = useOpenExternal();
  const md = getAppMode() === 'md';
  const second = detail ?? (md && !valueRight ? value : undefined);
  const right = md && !valueRight ? undefined : value;
  const interactive = onClick !== undefined || href !== undefined;
  const classes = [
    'mp-onb-row',
    'mp-set-row',
    !interactive && 'mp-onb-row--static',
    !icon && 'mp-set-noicon',
    danger && 'mp-onb-row--danger',
    center && 'mp-set-row--center',
  ]
    .filter(Boolean)
    .join(' ');
  const body = (
    <>
      {icon && (
        <span className="mp-set-ic">
          <SettingsIcon name={icon} size={md ? 24 : 18} />
        </span>
      )}
      {center ? (
        <span className="mp-onb-t">{title}</span>
      ) : (
        <span className="mp-onb-g">
          <span className="mp-onb-t">{title}</span>
          {second !== undefined && <span className="mp-onb-d mp-onb-num">{second}</span>}
        </span>
      )}
      {right !== undefined && <span className="mp-onb-v mp-onb-num">{right}</span>}
      {trailing}
      {interactive && href !== undefined && (
        <span className="mp-onb-ch mp-set-ext">
          <SettingsIcon name="external" size={md ? 20 : 18} />
        </span>
      )}
      {onClick !== undefined && !md && !center && (
        <span className="mp-onb-ch">
          <ChevronGlyph />
        </span>
      )}
    </>
  );
  if (href !== undefined) {
    return (
      <a
        className={classes}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={testId}
        onClick={(e) => {
          e.preventDefault();
          open(href);
        }}
      >
        {body}
      </a>
    );
  }
  if (onClick !== undefined) {
    return (
      <button type="button" className={classes} data-testid={testId} onClick={onClick}>
        {body}
      </button>
    );
  }
  return (
    <div className={classes} data-testid={testId}>
      {body}
    </div>
  );
}

/** The switch of the kit (iOS 51 x 31) and of Material (52 x 32), one markup. */
export function Switch({
  checked,
  onChange,
  label,
  testId,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-testid={testId}
      className={checked ? 'mp-set-sw on' : 'mp-set-sw'}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

/**
 * A modal with dialog behaviour: focus moves in, Tab stays inside, Escape and the dimmed background
 * close it, and focus returns to what opened it. `sheet` slides from the bottom (the kit's sheet);
 * `alert` is the centred destructive confirmation.
 */
export function Overlay({
  kind = 'sheet',
  title,
  children,
  onClose,
  testId,
}: {
  kind?: 'sheet' | 'alert';
  title: string;
  children: ReactNode;
  onClose: () => void;
  testId?: string;
}) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  useBackClose(true, onClose);

  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>('input, button');
    first?.focus();
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(
      box.current?.querySelectorAll<HTMLElement>('input, button:not(:disabled)') ?? [],
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="mp-onb-sheetwrap mp-set-overlay" data-kind={kind} onKeyDown={onKeyDown}>
      <div className="mp-onb-dim" data-testid="sheet-dim" onClick={onClose} />
      <div
        ref={box}
        className={kind === 'alert' ? 'mp-set-alert' : 'mp-onb-sheet'}
        role={kind === 'alert' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
      >
        {kind === 'sheet' && <div className="mp-onb-grab" aria-hidden="true" />}
        <h2 id={titleId} className="mp-onb-sheet__title">
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A full-width action button of a dialog (`tonal` and `danger` change the colours). */
export function DialogButton({
  children,
  onClick,
  variant = 'primary',
  testId,
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'tonal' | 'danger';
  testId?: string;
}) {
  const cls =
    variant === 'tonal'
      ? 'mp-onb-btn mp-onb-btn--tonal'
      : variant === 'danger'
        ? 'mp-onb-btn mp-set-btn--danger'
        : 'mp-onb-btn';
  return (
    <button type="button" className={cls} data-testid={testId} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}
