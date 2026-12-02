// SPDX-License-Identifier: GPL-3.0-only
// The shopping list on the desktop layout (docs/design/shopping-list.md SL 12, artboard 145): a page of
// the sidebar (key 4). A table (tick, item, why, to buy) grouped as on the phone, the selected line
// in the 372 px side pane (`?line=`), "Copy as text" and "Print" in the header, A adds an item and
// P prints. No "in the shop" mode; ticks work, and "Add what I bought" opens the queue in the main
// pane (`/tabs/shopping/bought`).
import { IonPage } from '@ionic/react';
import { Fragment, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { liveBags, scopeParam } from '../../../domain/bag';
import { toBuyCount, type ShoppingLine, type ShoppingSection } from '../../../domain/shopping';
import { ROUTES, shoppingBoughtPath } from '../../../routes';
import { Icon } from '../../components/Icon';
import { ScopeControl } from '../../components/ScopeControl';
import { UndoToast } from '../../components/UndoToast';
import { useLayout } from '../../hooks/useLayout';
import { useOperations } from '../../hooks/useOperations';
import { useToday } from '../../hooks/useToday';
import { usePageKeys } from '../../shortcuts/useShortcuts';
import { AddItemSheet } from './AddItemSheet';
import { BoughtScreen } from './BoughtScreen';
import { LineDetail } from './LineDetail';
import { useShareActions } from './ShareSheet';
import { detailTitle, useShoppingModel } from './ShoppingScreen';
import { useShoppingNav } from './ShoppingPage';
import './shopping.css';

const ORDER: readonly ShoppingSection[] = ['yours', 'reach', 'replace', 'essentials', 'bag'];

export function ShoppingDesk() {
  const { pathname, search, setQuery, navigate } = useShoppingNav();
  const layout = useLayout();
  if (pathname.startsWith(ROUTES.shoppingDeskBought)) {
    return (
      <IonPage data-testid="page-bought" className={`mp-desk-page mp-split mp-split--${layout}`}>
        <div className="mp-split__main" id="mp-content">
          <div className="mp-split__scroll">
            <BoughtScreen onNavigate={navigate} onBack={() => navigate(ROUTES.shoppingDesk)} />
          </div>
        </div>
      </IonPage>
    );
  }
  return <DeskList search={search} setQuery={setQuery} navigate={navigate} layout={layout} />;
}

function DeskList({
  search,
  setQuery,
  navigate,
  layout,
}: {
  search: string;
  setQuery: ReturnType<typeof useShoppingNav>['setQuery'];
  navigate(path: string): void;
  layout: string;
}) {
  const { t } = useTranslation('shopping');
  const { t: tc } = useTranslation('common');
  const ops = useOperations();
  const today = useToday();
  const model = useShoppingModel(search);
  const { inventory, scope, list, categories, text } = model;
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; undo?: () => void } | null>(null);
  const notify = useCallback((message: string, undo?: () => void) => setToast({ id: Date.now(), message, ...(undo ? { undo } : {}) }), []);
  const share = useShareActions({ lines: list?.lines, categories, text, today, scope: scopeParam(scope), notify });
  usePageKeys(ROUTES.shoppingDesk, {
    add: () => {
      setAdding(true);
      return true;
    },
    print: () => {
      void share.print();
      return true;
    },
    escape: () => {
      if (!model.lineId) return false;
      setQuery({ line: null });
      return true;
    },
  });

  if (!inventory || !list || !categories) return <IonPage data-testid="page-shopping" className="mp-desk-page" />;
  const lines = list.lines;
  const selected = model.lineId ? lines.find((l) => l.id === model.lineId) : undefined;
  const bags = liveBags(inventory.locations);
  const basket = lines.filter((l) => l.checked && !l.leftOut);
  const open = lines.filter((l) => !l.checked && !l.leftOut);
  const groups: Array<{ key: string; title: string; lines: ShoppingLine[] }> = [];
  for (const s of ORDER) {
    if (s === 'bag') {
      for (const bagId of [...new Set(open.filter((l) => l.section === 'bag').map((l) => l.bagId))]) {
        groups.push({ key: `bag:${bagId}`, title: t('section.bag', { bag: text.bagName(bagId) }), lines: open.filter((l) => l.section === 'bag' && l.bagId === bagId) });
      }
      continue;
    }
    const ls = open.filter((l) => l.section === s);
    if (ls.length === 0) continue;
    const title =
      s === 'yours' ? t('section.yours') : s === 'reach' ? t('section.reach', { days: inventory.settings.targetDays }) : s === 'replace' ? t('section.replace') : t('section.essentials');
    groups.push({ key: s, title, lines: ls });
  }
  if (basket.length > 0) groups.push({ key: 'basket', title: t('section.basket'), lines: basket });
  const leftOut = lines.filter((l) => l.leftOut);
  if (leftOut.length > 0) groups.push({ key: 'leftOut', title: t('section.leftOut'), lines: leftOut });
  const toBuy = toBuyCount(lines);
  const sub = scope.kind === 'home' ? t('countHome', { count: toBuy }) : t('count', { count: toBuy });

  const row = (l: ShoppingLine) => {
    const amount = text.amountText(l);
    return (
      <tr
        key={l.id}
        className={`mp-sl-tr${l.checked ? ' done' : ''}${selected?.id === l.id ? ' mp-tbl__row--sel' : ''}`}
        aria-selected={selected?.id === l.id}
        data-testid={`line-${l.id}`}
      >
        <td className="mp-sl-tdck">
          <button
            type="button"
            className={`mp-sl-ck${l.checked ? ' on' : ''}`}
            role="checkbox"
            aria-checked={l.checked}
            aria-label={text.label(l)}
            onClick={() => void ops.setChecked(l.id, !l.checked, l.foldedRowIds)}
            data-testid={`tick-${l.id}`}
          >
            <i />
          </button>
        </td>
        <td>
          <button type="button" className="mp-sl-tdname" onClick={() => setQuery({ line: l.id })} data-testid={`open-${l.id}`}>
            {text.name(l)}
          </button>
        </td>
        <td className="mp-sl-tdwhy mp-num">{text.sub(l)}</td>
        <td className="mp-sl-tdamt mp-num">{amount}</td>
      </tr>
    );
  };

  return (
    <IonPage data-testid="page-shopping" className={`mp-desk-page mp-split mp-sl-desk mp-split--${layout}`}>
      <div className="mp-split__main" id="mp-content">
        <div className="mp-split__scroll">
          <header className="mp-desk-head">
            <div className="mp-desk-head__titles">
              <h1 className="mp-desk-head__title" tabIndex={-1} data-desk-heading>
                {t('title')}
              </h1>
              <p className="mp-desk-head__sub mp-num" data-testid="shopping-count">
                {`${sub} · ${list.starter ? t('starter.count') : t('follows')}`}
              </p>
            </div>
            {bags.length > 0 && (
              <ScopeControl
                testId="shopping-scope"
                className="mp-scope-row--desk"
                label={t('scope.a11y')}
                fixed={[
                  { value: 'all', label: tc('scope.all') },
                  { value: 'home', label: tc('scope.atHome') },
                ]}
                bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: text.bagName(b.id) }))}
                value={scopeParam(scope)}
                onChange={(v) => {
                  void ops.setShoppingMeta({ scope: v });
                  setQuery({ scope: v, line: null });
                }}
                moreLabel={tc('scope.bags')}
                pickTitle={tc('scope.pick.title')}
                cancelLabel={tc('actions.cancel')}
              />
            )}
            <button type="button" className="mp-desk-btn" onClick={() => void share.copy()} data-testid="shopping-copy">
              <Icon name="copy" size={18} />
              {t('share.copyText')}
            </button>
            <button type="button" className="mp-desk-btn" onClick={() => void share.print()} data-testid="shopping-print" aria-keyshortcuts="P">
              <Icon name="print" size={18} />
              {t('share.printShort')}
            </button>
            <button type="button" className="mp-desk-btn mp-desk-btn--primary" onClick={() => setAdding(true)} data-testid="shopping-add" aria-keyshortcuts="A">
              <Icon name="plus" size={18} />
              {t('desk.addItem')}
            </button>
          </header>
          {list.starter && lines.length > 0 && <p className="mp-desk-foot">{t('starter.hint', { days: inventory.settings.targetDays })}</p>}
          {lines.length === 0 ? (
            <div className="mp-desk-empty" data-testid="shopping-empty">
              <h2>{t('empty.title')}</h2>
              <p className="mp-num">{t('empty.body', { days: inventory.settings.targetDays, horizon: list.horizon })}</p>
              <p className="mp-desk-foot">{t('empty.foot')}</p>
            </div>
          ) : (
            <>
              <table className="mp-tbl mp-sl-tbl" aria-label={t('title')} data-testid="shopping-table">
                <thead className="mp-tbl__head--quiet">
                  <tr>
                    <th scope="col" className="mp-sl-tdck">
                      <span className="mp-sr-only">{t('desk.got')}</span>
                    </th>
                    <th scope="col">{t('desk.item')}</th>
                    <th scope="col">{t('desk.why')}</th>
                    <th scope="col" className="mp-sl-tdamt">
                      {t('desk.toBuy')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <Fragment key={g.key}>
                      <tr className="mp-tbl__group" data-testid={`section-${g.key}`}>
                        <th scope="colgroup" colSpan={4}>
                          <span>{g.title}</span>
                          <span className="mp-tbl__sum mp-num">{g.key === 'replace' ? t('section.replaceHint', { days: list.horizon }) : g.lines.length}</span>
                        </th>
                      </tr>
                      {g.lines.map(row)}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {basket.length > 0 && (
                <div className="mp-sl-deskbar">
                  <button type="button" className="mp-desk-btn mp-desk-btn--primary" onClick={() => navigate(shoppingBoughtPath())} data-testid="shopping-bought">
                    {t('bought.cta', { count: basket.length })}
                  </button>
                </div>
              )}
              <p className="mp-desk-foot">{t('foot.rounding')}</p>
            </>
          )}
        </div>
      </div>
      {selected ? (
        <aside className="mp-pane mp-sl-pane" aria-label={text.name(selected)} data-testid="detail-pane">
          <div className="mp-pane__head">
            <h2 className="mp-pane__title" data-testid="pane-heading">
              {detailTitle(selected, text, t)}
            </h2>
            <button type="button" className="mp-desk-iconbtn" aria-label={t('detail.close')} onClick={() => setQuery({ line: null })} data-testid="pane-close">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="mp-pane__body">
            <LineDetail
              key={selected.id}
              line={selected}
              text={text}
              products={inventory.products}
              categories={categories}
              onPack={(choice) => void ops.setPack(selected.id, choice)}
              onLeftOut={(v) =>
                void ops.setLeftOut(selected.id, v).then(() => {
                  setQuery({ line: null });
                  if (v) notify(t('toast.leftOut', { name: text.name(selected) }), () => void ops.setLeftOut(selected.id, false));
                })
              }
              onSave={(edit) => void ops.editLine(selected.id, edit).then(() => setQuery({ line: null }))}
              onRemove={() =>
                void ops.removeLine(selected.id).then((r) => {
                  setQuery({ line: null });
                  if (r) notify(t('toast.removed', { name: text.name(selected) }), () => void ops.restoreLine(r));
                })
              }
              onDone={() => setQuery({ line: null })}
            />
          </div>
        </aside>
      ) : null}
      {adding && (
        <AddItemSheet
          products={inventory.products}
          categories={categories}
          text={text}
          onAddManual={async (input) => {
            await ops.addManual(input);
          }}
          onAddProduct={async (productId, quantity) => {
            await ops.addProduct({ productId, quantity });
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.undo ? tc('actions.undo') : undefined}
          onAction={toast.undo}
          onDismiss={() => setToast(null)}
        />
      )}
    </IonPage>
  );
}

export default ShoppingDesk;
