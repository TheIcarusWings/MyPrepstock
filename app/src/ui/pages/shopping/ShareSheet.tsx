// SPDX-License-Identifier: GPL-3.0-only
// Share or print (docs/design/shopping-list.md SL 10, artboard 139): a preview of the text, "Share as
// text" through the phone's share sheet (or copied where there is none), "Copy", and "Print or save
// as PDF" through the PDF service (Japanese and Chinese print as HTML, as the inventory sheet does).
// Only what is still to buy is shared; the app sends nothing itself.
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingLine } from '../../../domain/shopping';
import { shoppingText } from '../../../domain/shoppingText';
import type { Category } from '../../../domain/types';
import { formatDate } from '../../../i18n/format';
import { textFormat } from '../../../i18n/shopping';
import { Icon } from '../../components/Icon';
import { useServices } from '../../hooks/useServices';
import { Sheet } from './Sheet';
import type { LineText } from './text';

const PREVIEW_LINES = 10;

export function useShareActions(args: {
  lines: readonly ShoppingLine[] | undefined;
  categories: readonly Category[] | undefined;
  text: LineText;
  today: string;
  scope: string;
  notify(message: string): void;
}) {
  const { t, i18n } = useTranslation('shopping');
  const { platform, pdf } = useServices();
  const { lines, categories, text, today, scope, notify } = args;
  const body = useMemo(
    () =>
      lines && categories
        ? shoppingText(
            lines,
            categories,
            textFormat({ ...text.ctx, categories, heading: t('share.heading', { date: formatDate(today) }), language: i18n.language }),
          )
        : '',
    [lines, categories, text, t, today, i18n.language],
  );
  const share = useCallback(async () => {
    const result = await platform.shareText(body, t('title'));
    if (result === 'copied') notify(t('toast.copied'));
    else if (result === 'failed') notify(t('toast.copyFailed'));
  }, [platform, body, t, notify]);
  const copy = useCallback(async () => {
    notify(t((await platform.copyText(body)) ? 'toast.copied' : 'toast.copyFailed'));
  }, [platform, body, t, notify]);
  const print = useCallback(async () => {
    try {
      const sheet = await pdf.buildShoppingList(scope);
      if (sheet.kind === 'pdf') await platform.shareFile(sheet.fileName, sheet.blob, 'application/pdf');
      else await platform.printHtml(sheet.html, sheet.fileName);
    } catch {
      notify(t('share.printFailed'));
    }
  }, [pdf, platform, scope, notify, t]);
  return { body, share, copy, print };
}

export function ShareSheet({
  body,
  onShare,
  onCopy,
  onPrint,
  onClose,
}: {
  body: string;
  onShare(): void;
  onCopy(): void;
  onPrint(): void;
  onClose(): void;
}) {
  const { t } = useTranslation('shopping');
  const all = body.trimEnd().split('\n');
  const listed = all.filter((l) => l.startsWith('- ')).length;
  const shown: string[] = [];
  let counted = 0;
  for (const l of all) {
    if (l.startsWith('- ')) {
      if (counted >= PREVIEW_LINES) continue;
      counted += 1;
    }
    shown.push(l);
  }
  while (shown.length > 0 && !shown[shown.length - 1]?.startsWith('- ') && shown.length > 1) shown.pop();
  const more = listed - counted;
  const preview = more > 0 ? `${shown.join('\n')}\n${t('share.more', { count: more })}` : shown.join('\n');
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet title={t('share.title')} testId="share-sheet" onClose={onClose}>
      <pre className="mp-sl-txt mp-num" aria-label={t('share.preview')} data-testid="share-preview">
        {preview}
      </pre>
      <div className="mp-sl-grp">
        <button type="button" className="mp-sl-act" onClick={run(onShare)} data-testid="share-text" data-autofocus>
          <span className="mp-sl-ic">
            <Icon name="share" size={20} />
          </span>
          <span className="mp-sl-g">
            <span className="mp-sl-t">{t('share.text')}</span>
            <span className="mp-sl-d">{t('share.textSub')}</span>
          </span>
        </button>
        <button type="button" className="mp-sl-act" onClick={run(onCopy)} data-testid="share-copy">
          <span className="mp-sl-ic">
            <Icon name="copy" size={20} />
          </span>
          <span className="mp-sl-g">
            <span className="mp-sl-t">{t('share.copy')}</span>
          </span>
        </button>
        <button type="button" className="mp-sl-act" onClick={run(onPrint)} data-testid="share-print">
          <span className="mp-sl-ic">
            <Icon name="print" size={20} />
          </span>
          <span className="mp-sl-g">
            <span className="mp-sl-t">{t('share.print')}</span>
            <span className="mp-sl-d">{t('share.printSub')}</span>
          </span>
        </button>
      </div>
      <p className="mp-sl-foot">{t('share.foot')}</p>
    </Sheet>
  );
}
