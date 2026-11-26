// SPDX-License-Identifier: GPL-3.0-only
// The keyboard shortcuts dialog (docs/design/desktop-web.md §6, artboard 46): drawn from the same
// registry as the key handler, with the switch that turns single-key shortcuts off (WCAG 2.1.4).
import { IonModal } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { HELP_ROWS, type ShortcutGroup } from '../shortcuts/registry';
import { DialogHead } from './DialogHead';
import { setShortcutsEnabled, useShortcutsEnabled } from './prefs';

const GROUPS: readonly ShortcutGroup[] = ['anywhere', 'inList', 'onItem'];

export function ShortcutsSwitch({ testId }: { testId: string }) {
  const { t } = useTranslation('desktop');
  const on = useShortcutsEnabled();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={t('shortcuts.switch')}
      className={`mp-desk-switch${on ? ' mp-desk-switch--on' : ''}`}
      onClick={() => setShortcutsEnabled(!on)}
      data-testid={testId}
    >
      <span />
    </button>
  );
}

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const { t } = useTranslation('desktop');
  return (
    <IonModal
      id="mp-shortcuts-dialog"
      className="mp-desk-modal mp-desk-modal--keys mp-desk-modal--fit"
      isOpen={open}
      onDidDismiss={onClose}
      aria-labelledby="mp-keys-title"
    >
      <div className="mp-desk-dialog" data-testid="shortcuts-dialog">
        <DialogHead titleId="mp-keys-title" title={t('shortcuts.title')} onClose={onClose} />
        <div className="mp-desk-dialog__body mp-keys">
          {GROUPS.map((group) => (
            <section key={group} aria-labelledby={`mp-keys-${group}`}>
              <h3 className="mp-desk-lbl" id={`mp-keys-${group}`}>
                {t(`shortcuts.${group}`)}
              </h3>
              <dl className="mp-keys__list">
                {HELP_ROWS.filter((r) => r.group === group).map((row) => (
                  <div key={row.labelKey} className="mp-keys__row">
                    <dt>{t(row.labelKey)}</dt>
                    <dd>
                      {row.caps.map((cap) => (
                        <kbd key={cap} className="mp-key">
                          {cap}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <div className="mp-desk-dialog__foot">
          <span className="mp-desk-dialog__note">{t('shortcuts.pause')}</span>
          <span aria-hidden="true">{t('shortcuts.switch')}</span>
          <ShortcutsSwitch testId="shortcuts-switch" />
        </div>
      </div>
    </IonModal>
  );
}
