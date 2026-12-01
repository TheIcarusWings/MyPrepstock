// SPDX-License-Identifier: GPL-3.0-only
// The "Check the label" step `chk` (docs/design/label-check.md §3.1–§3.5; canvas artboards 47–50,
// 56, 57): "Does this match the pack?" with the check card. "Looks right" confirms and advances; a
// fix confirms too and advances once nothing is left to check; "Skip for now" advances without
// confirming. "Read from label" (§4) fills the card from a photo: the primary action while the card
// is empty (§3.5, artboard 49), a tonal one under the values otherwise; the values read run through
// the same rules. Nothing is written here: the add flow saves the card's values on Saved.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useState, type Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { draftFlags, isCheckRole, type CheckRole, type LabelField } from '../../../domain/labelCheck';
import type { AddEvent, AddFlowState, LabelDraft, Product, UnitSystem } from '../../../domain/types';
import { CheckCard } from '../../components/LabelCheck/CheckCard';
import { ReadFromLabel } from '../../components/LabelCheck/ReadFromLabel';
import { Question } from './steps';

export function CheckStep({
  state,
  send,
  system,
  unit,
}: {
  state: AddFlowState;
  send: Dispatch<AddEvent>;
  system: UnitSystem;
  unit?: Pick<Product, 'unit' | 'unitLabel'>;
}) {
  const { t } = useTranslation('add');
  const [editRequest, setEditRequest] = useState<{ field: LabelField; seq: number } | null>(null);
  const draft = state.label;
  const role = state.role;
  if (!draft || !isCheckRole(role)) return null;
  const checkRole: CheckRole = role;
  const flags = draftFlags(draft, checkRole);
  const hasValues = draft.massG !== null || draft.volumeMl !== null || draft.kcalPer100 !== null || draft.kcalPerUnit !== null;
  const hint = !hasValues
    ? checkRole === 'food'
      ? t('chk.hint.empty.food')
      : t(`chk.hint.empty.${checkRole}`)
    : `${t(`chk.hint.${checkRole}`)}${flags.length > 0 ? ` ${t('chk.hint.flag')}` : ''}`;

  const reader = (primary: boolean) => (
    <ReadFromLabel
      draft={draft}
      role={checkRole}
      system={system}
      primary={primary}
      onUse={(next: LabelDraft) => send({ type: 'setLabel', label: next })}
      onTypeInstead={(field) => setEditRequest((r) => ({ field, seq: (r?.seq ?? 0) + 1 }))}
      onSkip={() => send({ type: 'checkDone', checked: false })}
    />
  );

  return (
    <>
      <Question title={hasValues ? t('chk.title') : t('chk.titleEmpty')} hint={hint} />
      {!hasValues && <div className="mp-chk-lead">{reader(true)}</div>}
      <CheckCard
        readSlot={hasValues ? reader(false) : undefined}
        requestEdit={editRequest}
        draft={draft}
        role={checkRole}
        mode="add"
        system={system}
        unit={unit}
        onChange={(next, reason) => {
          // A fix answers the question; once nothing is left to check the flow moves on (canvas 48).
          if (reason === 'fix' && draftFlags(next, checkRole).length === 0) send({ type: 'checkDone', checked: true, label: next });
          else send({ type: 'setLabel', label: next });
        }}
        onEffect={(effect) => {
          if (effect.kind === 'moveToFood') send({ type: 'setCategory', categoryId: 'cat_food', role: 'food' });
        }}
      />
      <div className="mp-chk-actions">
        {flags.length === 0 && (
          <button
            type="button"
            className="mp-add__btn"
            onClick={() => send({ type: 'checkDone', checked: true })}
            data-testid="chk-looks-right"
          >
            {t('chk.looksRight')}
          </button>
        )}
        {flags.length > 0 && (
          // Flags never block (§2 rule 3): the step can always be left without an answer.
          <button
            type="button"
            className="mp-add__tx"
            onClick={() => send({ type: 'checkDone', checked: false })}
            data-testid="chk-skip"
          >
            {t('chk.skip')}
          </button>
        )}
      </div>
      <p className="mp-chk-foot">{t('chk.foot')}</p>
    </>
  );
}
