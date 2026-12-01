// SPDX-License-Identifier: GPL-3.0-only
// The "Read from label" entry point of the check card (docs/design/label-check.md §4.1; canvas
// artboards 47, 49): a button in the add flow's check step and on the item screen. The reader
// itself (screens, strings, engine) is a lazy chunk that the PWA does not precache: it is cached
// with the reading data on the first download (ADR-0009). Offline before that, the chunk cannot
// load, and this button says so in place and offers typing instead, so it never fails silently.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { withNamespaces } from '../../../i18n';
import type { CheckRole, LabelField } from '../../../domain/labelCheck';
import type { LabelDraft, UnitSystem } from '../../../domain/types';
import './readFromLabel.css';

const loadSheet = () => lazy(() => withNamespaces(['labelReader'], () => import('../LabelReader/ReadLabelSheet')));
/** Replaced after a failed load: React keeps a rejected lazy component rejected for good. */
let ReadLabelSheet = loadSheet();

export interface ReadFromLabelProps {
  draft: LabelDraft;
  role: CheckRole;
  system: UnitSystem;
  /** The primary action of an empty check step (§3.5); tonal otherwise. */
  primary?: boolean;
  disabled?: boolean;
  /** "Use these": the working copy with the values read (source `label`). */
  onUse(next: LabelDraft): void;
  /** "Type it instead": the card opens the inline edit of this field. */
  onTypeInstead(field: LabelField): void;
  /** "Skip for now" on the could-not-read screen (the add flow). */
  onSkip?(): void;
}

/** Catches a reader chunk that cannot load (offline before the first download). */
class LoadBoundary extends Component<{ onError(): void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export const cameraIcon = (size: number) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className="mp-chk-read__icon">
    <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
);

export function ReadFromLabel(props: ReadFromLabelProps) {
  const { t } = useTranslation('add');
  const [open, setOpen] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [run, setRun] = useState(0);
  const firstField: LabelField = props.role === 'food' && props.draft.kcalPer100 === null && props.draft.kcalPerUnit === null && (props.draft.massG !== null || props.draft.volumeMl !== null) ? 'energy' : 'size';

  return (
    <div className="mp-chk-read" data-testid="read-label-entry">
      <button
        type="button"
        className={`mp-chk-read__btn${props.primary ? ' mp-chk-read__btn--primary' : ''}`}
        disabled={props.disabled}
        onClick={() => {
          setUnavailable(false);
          setRun((n) => n + 1);
          setOpen(true);
        }}
        data-testid="read-label"
      >
        {cameraIcon(props.primary ? 22 : 20)}
        {t('chk.readLabel')}
      </button>
      {unavailable && (
        <div className="mp-chk-read__unavailable" role="status" data-testid="read-label-unavailable">
          <p>{t('chk.readUnavailable')}</p>
          <button type="button" className="mp-chk-read__type" onClick={() => props.onTypeInstead(firstField)} data-testid="read-label-type">
            {t('chk.readTypeInstead')}
          </button>
        </div>
      )}
      {open && (
        <LoadBoundary
          key={run}
          onError={() => {
            ReadLabelSheet = loadSheet();
            setOpen(false);
            setUnavailable(true);
          }}
        >
          <Suspense fallback={null}>
            <ReadLabelSheet
              draft={props.draft}
              role={props.role}
              system={props.system}
              // The sheet closes itself (its dismiss animation restores the page under it); it is
              // unmounted only once it has gone, never while Ionic still hides the page.
              onClose={() => setOpen(false)}
              onUse={props.onUse}
              onTypeInstead={props.onTypeInstead}
              onSkip={props.onSkip}
            />
          </Suspense>
        </LoadBoundary>
      )}
    </div>
  );
}
