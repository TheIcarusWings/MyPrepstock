// SPDX-License-Identifier: GPL-3.0-only
// The editor both the Categories and the Locations pages are made of: a list of names, "Add",
// "Rename" on each row and "Delete" where deleting is allowed, with the name rules of docs/
// architecture.md 4.4 and 4.5 (1 to 40 characters, unique among live ones ignoring case).
import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PlusGlyph } from '../onboarding/icons';
import { SettingsIcon } from './icons';
import { DialogButton, Foot, Group, Overlay, SettingsFrame } from './parts';

export interface NamedItem {
  id: string;
  /** The name shown (the translated name of a built-in one). */
  name: string;
  /** A label under the name, e.g. "Built in". */
  tag?: string;
  deletable: boolean;
}

export type NameProblem = 'empty' | 'long' | 'duplicate';

/** §4.4 / §4.5: trimmed, 1 to 40 characters, unique among live names ignoring case. */
export function checkName(raw: string, others: readonly string[]): NameProblem | null {
  const name = raw.trim();
  if (name === '') return 'empty';
  if (name.length > 40) return 'long';
  const key = name.toLocaleLowerCase();
  if (others.some((o) => o.trim().toLocaleLowerCase() === key)) return 'duplicate';
  return null;
}

function NamePrompt({
  title,
  initial,
  others,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  /** The names of the other live items. */
  others: readonly string[];
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation(['settings', 'common']);
  const [text, setText] = useState(initial);
  const [problem, setProblem] = useState<NameProblem | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const found = checkName(text, others);
    setProblem(found);
    if (found) return;
    setBusy(true);
    try {
      await onSave(text.trim());
      onClose();
    } catch {
      setProblem('failed');
      setBusy(false);
    }
  };

  const message = {
    empty: t('settings:list.errorEmpty'),
    long: t('settings:list.errorLong'),
    duplicate: t('settings:list.errorDuplicate'),
    failed: t('settings:list.errorFailed'),
  };
  return (
    <Overlay title={title} onClose={onClose} testId="name-prompt">
      <form className="mp-set-field" onSubmit={(e) => void submit(e)} noValidate>
        <label htmlFor="mp-set-name">{t('settings:list.nameLabel')}</label>
        <input
          id="mp-set-name"
          type="text"
          autoComplete="off"
          value={text}
          data-testid="name-input"
          aria-invalid={problem !== null}
          aria-describedby={problem ? 'mp-set-name-error' : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
        />
        {problem && (
          <p id="mp-set-name-error" className="mp-set-error" role="alert">
            {message[problem]}
          </p>
        )}
      </form>
      <DialogButton testId="name-save" onClick={() => void submit()}>
        {t('settings:list.save')}
      </DialogButton>
      <DialogButton variant="tonal" onClick={onClose}>
        {t('common:actions.cancel')}
      </DialogButton>
    </Overlay>
  );
}

type Prompt = { kind: 'add' } | { kind: 'rename'; item: NamedItem } | null;

export function NamedListPage({
  testId,
  title,
  foot,
  items,
  labels,
  error,
  onAdd,
  onRename,
  onDelete,
  children,
}: {
  testId: string;
  title: string;
  foot: string;
  items: readonly NamedItem[] | undefined;
  labels: { add: string; addTitle: string; renameTitle: string };
  /** A message about the last delete that did not go through. */
  error?: string | null;
  onAdd: (name: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  /** Asks to delete; the page decides what the confirmation is. */
  onDelete: (item: NamedItem) => void;
  /** Dialogs of the page (delete confirmation, move sheet). */
  children?: ReactNode;
}) {
  const { t } = useTranslation('settings');
  const [prompt, setPrompt] = useState<Prompt>(null);
  const names = (items ?? []).map((i) => i.name);
  return (
    <SettingsFrame testId={testId} title={title} back>
      {items && (
        <>
          <div className="mp-set-listgap" />
          <Group testId="named-list">
            {items.map((item) => (
              <div key={item.id} className="mp-onb-row mp-onb-row--static" data-testid="list-row">
                <span className="mp-onb-g">
                  <span className="mp-onb-t">{item.name}</span>
                  {item.tag && <span className="mp-onb-d">{item.tag}</span>}
                </span>
                <button
                  type="button"
                  className="mp-set-icbtn"
                  aria-label={t('list.renameA11y', { name: item.name })}
                  onClick={() => setPrompt({ kind: 'rename', item })}
                >
                  <SettingsIcon name="edit" size={20} />
                </button>
                {item.deletable && (
                  <button
                    type="button"
                    className="mp-set-icbtn mp-set-icbtn--danger"
                    aria-label={t('list.deleteA11y', { name: item.name })}
                    onClick={() => onDelete(item)}
                  >
                    <SettingsIcon name="trash" size={20} />
                  </button>
                )}
              </div>
            ))}
          </Group>
          <div className="mp-onb-grp mp-onb-grp--gap">
            <button
              type="button"
              className="mp-onb-row mp-onb-row--accent"
              data-testid="add-item"
              onClick={() => setPrompt({ kind: 'add' })}
            >
              <PlusGlyph />
              <span className="mp-onb-t">{labels.add}</span>
            </button>
          </div>
          {error && (
            <p className="mp-set-error mp-set-errorline" role="alert">
              {error}
            </p>
          )}
          <Foot>{foot}</Foot>
        </>
      )}
      {prompt?.kind === 'add' && (
        <NamePrompt
          title={labels.addTitle}
          initial=""
          others={names}
          onSave={onAdd}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'rename' && (
        <NamePrompt
          title={labels.renameTitle}
          initial={prompt.item.name}
          others={names.filter((n) => n !== prompt.item.name)}
          onSave={(name) => onRename(prompt.item.id, name)}
          onClose={() => setPrompt(null)}
        />
      )}
      {children}
    </SettingsFrame>
  );
}
