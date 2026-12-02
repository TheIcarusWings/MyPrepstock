// SPDX-License-Identifier: GPL-3.0-only
// "Preview before importing" (artboard Export-Import): the file line, Unchanged / New / Conflicts with
// their counts, the conflict rule, the footnote and the Import and Cancel buttons. Nothing here writes:
// the parent applies the plan only when Import is tapped.
import { useTranslation } from 'react-i18next';
import type { ConflictRule, ImportPreview } from '../../../domain/types';
import { formatDate, joinSentences } from '../../../i18n/format';
import { Segmented } from '../onboarding/controls';
import { SettingsIcon } from '../settings/icons';
import { Foot, Group, Section } from '../settings/parts';
import { conflictReason, localDateOf, nameList, type ImportButton, type T } from './text';

export function ImportPreviewCard({
  preview,
  rule,
  onRule,
  button,
  applying,
  failed,
  onImport,
  onCancel,
}: {
  preview: ImportPreview;
  rule: ConflictRule;
  onRule: (rule: ConflictRule) => void;
  button: ImportButton;
  applying: boolean;
  failed: boolean;
  onImport: () => void;
  onCancel: () => void;
}) {
  const { t: translate } = useTranslation(['exportImport', 'common']);
  const t = translate as unknown as T;
  const conflicts = preview.conflicts.length;
  const fileLine =
    preview.fileKind === 'csv' || preview.createdAt === null
      ? t('preview.csvLine', { count: preview.productCount })
      : t('preview.createdLine', {
          date: formatDate(localDateOf(preview.createdAt)),
          count: preview.productCount,
        });

  return (
    <>
      <Section title={t('preview.section')}>
        <Group testId="import-preview">
          <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon">
            <span className="mp-onb-g">
              <span className="mp-onb-t mp-xi-file" data-testid="preview-file">
                {preview.fileName}
              </span>
              <span className="mp-onb-d mp-onb-num" data-testid="preview-line">
                {fileLine}
              </span>
            </span>
          </div>
          <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon" data-testid="preview-unchanged">
            <span className="mp-onb-g">
              <span className="mp-onb-t">{t('preview.unchanged')}</span>
              <span className="mp-onb-d">{t('preview.unchangedDetail')}</span>
            </span>
            <span className="mp-onb-v mp-onb-num mp-xi-count" data-testid="count-unchanged">
              {preview.unchanged.length}
            </span>
          </div>
          <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon" data-testid="preview-new">
            <span className="mp-onb-g">
              <span className="mp-onb-t">{t('preview.new')}</span>
              {preview.added.length > 0 && (
                <span className="mp-onb-d" data-testid="names-new">
                  {nameList(t, preview.added.map((p) => p.name))}
                </span>
              )}
            </span>
            <span className="mp-onb-v mp-onb-num mp-xi-count" data-testid="count-new">
              {preview.added.length}
            </span>
          </div>
          <div className="mp-onb-row mp-onb-row--static mp-set-row mp-set-noicon" data-testid="preview-conflicts">
            <span className="mp-onb-g">
              <span className="mp-onb-t">{t('preview.conflicts')}</span>
              {conflicts > 0 && (
                <span className="mp-onb-d" data-testid="names-conflicts">
                  {t('preview.conflictsDetail', {
                    names: nameList(t, preview.conflicts.map((c) => c.name)),
                    reason: conflictReason(t, preview.conflicts),
                  })}
                </span>
              )}
            </span>
            {conflicts > 0 ? (
              <span className="mp-xi-badge" data-testid="count-conflicts" aria-label={t('preview.conflictsCount', { count: conflicts })}>
                <SettingsIcon name="warn" size={14} />
                {conflicts}
              </span>
            ) : (
              <span className="mp-onb-v mp-onb-num mp-xi-count" data-testid="count-conflicts">
                0
              </span>
            )}
          </div>
          {conflicts > 0 && (
            <div className="mp-xi-rule" data-testid="conflict-rule">
              <span className="mp-xi-rule__legend">{t('preview.rule.legend', { count: conflicts })}</span>
              <Segmented<ConflictRule>
                label={t('preview.rule.group')}
                selected={rule}
                onSelect={onRule}
                testId="rule-seg"
                options={[
                  { value: 'keepNewest', label: t('preview.rule.keepNewest') },
                  { value: 'keepBoth', label: t('preview.rule.keepBoth') },
                ]}
              />
              <p className="mp-onb-d">{t('preview.rule.help')}</p>
              {rule === 'keepBoth' && (
                <p className="mp-onb-d" data-testid="keep-both-warning">
                  {t('preview.rule.helpBoth')}
                </p>
              )}
            </div>
          )}
        </Group>
      </Section>
      <Foot testId="preview-foot">
        {joinSentences([
          t('preview.foot'),
          preview.restoresSettings ? t('preview.footRestore') : t('preview.footKept'),
          // Go-bag G 6 rule 4: under Keep newest a matched bag's settings come from the file.
          ...(rule === 'keepNewest'
            ? (preview.bagSettings ?? []).map((b) =>
                t('preview.bagSettings', { bag: b.name ?? (b.nameKey ? t(`locations:${b.nameKey}` as 'locations:goBag') : '') }),
              )
            : []),
          // Owner decision, 27 Nov 2026: an older file never resets settings it predates.
          ...(preview.keepsNewerFields ? [t('preview.keepsNewerFields')] : []),
          // docs/design/shopping-list.md SL 9.3: "Also adds 3 shopping list items."
          ...(preview.shoppingAdded ? [t('preview.shopping', { count: preview.shoppingAdded })] : []),
        ])}
      </Foot>

      {failed && (
        <p className="mp-xi-message" role="alert" data-testid="apply-failed">
          {t('error.applyFailed')}
        </p>
      )}
      <div className="mp-xi-actions">
        <button
          type="button"
          className="mp-onb-btn"
          data-testid="import-apply"
          disabled={button.disabled || applying}
          onClick={onImport}
        >
          <span>{applying ? t('preview.button.importing') : failed ? t('error.retry') : button.label}</span>
        </button>
        <button type="button" className="mp-onb-btn mp-onb-btn--tonal" data-testid="import-cancel" onClick={onCancel}>
          <span>{t('common:actions.cancel')}</span>
        </button>
      </div>
    </>
  );
}
