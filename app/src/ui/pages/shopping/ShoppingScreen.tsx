// SPDX-License-Identifier: GPL-3.0-only
// The shopping list on the phone (docs/design/shopping-list.md SL 6, SL 7; artboards 133 to 136, 141 to
// 144). Plan: the list grouped by reason, with the scope switch, a line's details, "Add an item",
// share and print. In the shop: the same lines by aisle, 72 px rows that are the tick, "In the basket"
// at the bottom, the screen kept on. Ticks are saved at once; the mode is remembered on this device.
// Everything is local: no network call.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { liveBags, parseScope, scopeParam, validListScope, type ListScope } from '../../../domain/bag';
import { shopOrder, toBuyCount, type ShoppingLine, type ShoppingSection } from '../../../domain/shopping';
import { formatList } from '../../../i18n/format';
import { essentialsPath, shoppingBoughtPath } from '../../../routes';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import { ScopeControl } from '../../components/ScopeControl';
import { UndoToast } from '../../components/UndoToast';
import { useCategories, useInventory } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { useShoppingList, useShoppingMeta } from '../../hooks/useShopping';
import { useToday } from '../../hooks/useToday';
import { getAppMode } from '../../theme/mode';
import { AddItemSheet } from './AddItemSheet';
import { useKeepAwake } from './awake';
import { LineDetail } from './LineDetail';
import { ShareSheet, useShareActions } from './ShareSheet';
import { Sheet } from './Sheet';
import { useLineText, type LineText } from './text';
import './shopping.css';

export interface ShoppingScreenProps {
  search: string;
  /** Replaces the page's query (scope, mode, line). */
  setQuery(patch: { scope?: string | null; mode?: 'shop' | null; line?: string | null }): void;
  onNavigate(path: string): void;
  onBack(): void;
  /** Where toasts go: outside the scrolling content, at the bottom of the page. */
  toastHost?: HTMLElement | null;
}

interface Toast {
  id: number;
  message: string;
  undo?: () => void;
}

const SECTION_ORDER: readonly ShoppingSection[] = ['yours', 'reach', 'replace', 'essentials', 'bag'];

export function useShoppingModel(search: string) {
  const params = new URLSearchParams(search);
  const inventory = useInventory();
  const meta = useShoppingMeta();
  const raw = parseScope(params.get('scope')) ?? (meta ? parseScope(meta.scope) : null) ?? { kind: 'all' as const };
  const scope: ListScope = inventory ? validListScope(raw, inventory.locations) : raw;
  const list = useShoppingList(scope);
  const all = useShoppingList({ kind: 'all' });
  const categories = useCategories();
  const text = useLineText({
    products: inventory?.products,
    categories,
    locations: inventory?.locations,
    settings: inventory?.settings,
  });
  return { inventory, meta, scope, list, all, categories, text, lineId: params.get('line'), urlMode: params.get('mode') };
}

export function ShoppingScreen(props: ShoppingScreenProps) {
  const { search, setQuery } = props;
  const { t } = useTranslation('shopping');
  const { t: tc } = useTranslation('common');
  const ops = useOperations();
  const { platform, clock } = useServices();
  const today = useToday();
  const md = getAppMode() === 'md';
  const model = useShoppingModel(search);
  const { inventory, meta, scope, list, all, categories, text } = model;
  const [toast, setToast] = useState<Toast | null>(null);
  const [sheet, setSheet] = useState<'add' | 'share' | null>(null);
  const [showLeftOut, setShowLeftOut] = useState(false);
  const [announce, setAnnounce] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const notify = useCallback((message: string, undo?: () => void) => setToast({ id: Date.now(), message, ...(undo ? { undo } : {}) }), []);

  const slot = (node: ReactNode) => (props.toastHost ? createPortal(node, props.toastHost) : node);
  const shop = meta?.mode === 'shop';
  const awake = useKeepAwake(shop);

  // Android back (SL 4): a sheet closes itself first (useBackClose); in the shop, back leaves the
  // mode and keeps the ticks; otherwise the page goes back as usual.
  const latestSetQuery = useRef(setQuery);
  latestSetQuery.current = setQuery;
  useEffect(() => {
    if (!shop) return undefined;
    return platform.onBackButton(() => {
      void ops.setShoppingMeta({ mode: 'plan', startedAt: null }).then(() => latestSetQuery.current({ mode: null }));
      return true;
    });
  }, [shop, platform, ops]);

  // `?mode=shop` from a link: the device enters shop mode (SL 7).
  useEffect(() => {
    if (meta && model.urlMode === 'shop' && meta.mode !== 'shop') void ops.setShoppingMeta({ mode: 'shop', startedAt: clock.now() });
  }, [meta, model.urlMode, ops, clock]);

  // SL 9.1 clean-up when the list opens and on resume.
  const cleaned = useRef(false);
  const allIds = useMemo(() => new Set(all?.lines.map((l) => l.id) ?? []), [all]);
  const allRef = useRef(allIds);
  allRef.current = allIds;
  useEffect(() => {
    if (!all || cleaned.current) return;
    cleaned.current = true;
    void ops.cleanUpShopping(allIds).catch(() => 0);
  }, [all, allIds, ops]);
  useEffect(() => platform.onResume(() => void ops.cleanUpShopping(allRef.current).catch(() => 0)), [platform, ops]);

  const share = useShareActions({
    lines: list?.lines,
    categories,
    text,
    today,
    scope: scopeParam(scope),
    notify: (m) => notify(m),
  });

  if (!inventory || !list || !categories || !meta) return <div className="mp-sl" data-testid="shopping-loading" />;

  const lines = list.lines;
  const toBuy = toBuyCount(lines);
  const bags = liveBags(inventory.locations);
  const selected = model.lineId ? lines.find((l) => l.id === model.lineId) : undefined;

  const tick = async (line: ShoppingLine, from?: HTMLElement | null) => {
    platform.haptic('selection');
    const next = !line.checked;
    try {
      await ops.setChecked(line.id, next, line.foldedRowIds);
    } catch {
      notify(t('toast.failed'));
      return;
    }
    const left = toBuy + (next ? -1 : 1);
    setAnnounce(next ? t('shop.ticked.a11y', { name: text.name(line), left }) : t('shop.unticked', { name: text.name(line), left }));
    // Focus goes to the next line still to buy, not with the moved row (SL 14 rule 4).
    if (shop && next && from) {
      const rows = [...(root.current?.querySelectorAll<HTMLElement>('[data-open-row]') ?? [])];
      const at = rows.indexOf(from);
      window.setTimeout(() => {
        const fresh = [...(root.current?.querySelectorAll<HTMLElement>('[data-open-row]') ?? [])];
        (fresh[at] ?? fresh[fresh.length - 1])?.focus({ preventScroll: false });
      }, 0);
    }
  };

  const leaveOut = async (line: ShoppingLine, leftOut: boolean) => {
    await ops.setLeftOut(line.id, leftOut);
    setQuery({ line: null });
    if (leftOut) notify(t('toast.leftOut', { name: text.name(line) }), () => void ops.setLeftOut(line.id, false));
  };

  const startShop = async () => {
    await ops.setShoppingMeta({ mode: 'shop', startedAt: clock.now() });
    setQuery({ mode: 'shop', line: null });
    window.setTimeout(() => root.current?.querySelector<HTMLElement>('h1')?.focus(), 0);
  };
  const endShop = async (finish: boolean) => {
    await ops.setShoppingMeta({ mode: 'plan', startedAt: null });
    setQuery({ mode: null });
    if (finish) props.onNavigate(shoppingBoughtPath());
  };

  const detail = selected ? (
    <Sheet title={detailTitle(selected, text, t)} testId="line-sheet" onClose={() => setQuery({ line: null })}>
      <LineDetail
        line={selected}
        text={text}
        products={inventory.products}
        categories={categories}
        onPack={(choice) => void ops.setPack(selected.id, choice)}
        onLeftOut={(v) => void leaveOut(selected, v)}
        onSave={(edit) => void ops.editLine(selected.id, edit).then(() => setQuery({ line: null }))}
        onRemove={() =>
          void ops.removeLine(selected.id).then((row) => {
            setQuery({ line: null });
            if (row) notify(t('toast.removed', { name: text.name(selected) }), () => void ops.restoreLine(row));
          })
        }
        onDone={() => setQuery({ line: null })}
      />
    </Sheet>
  ) : null;

  const sheets = (
    <>
      {detail}
      {sheet === 'add' && (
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
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'share' && (
        <ShareSheet
          body={share.body}
          onShare={() => void share.share()}
          onCopy={() => void share.copy()}
          onPrint={() => void share.print()}
          onClose={() => setSheet(null)}
        />
      )}
      {toast &&
        slot(
          <UndoToast
            key={toast.id}
            message={toast.message}
            actionLabel={toast.undo ? tc('actions.undo') : undefined}
            onAction={toast.undo}
            onDismiss={() => setToast(null)}
          />,
        )}
      <p className="mp-sr-only" aria-live="polite" data-testid="shopping-announce">
        {announce}
      </p>
    </>
  );

  if (shop) {
    const open = lines.filter((l) => !l.checked && !l.leftOut);
    const basket = lines.filter((l) => l.checked && !l.leftOut);
    const total = open.length + basket.length;
    const groups = shopOrder(open, categories, text.name);
    return (
      <div className={`mp-sl mp-sl--shop${md ? ' md' : ''}`} ref={root} data-testid="shopping" data-mode="shop">
        <div className="mp-sl-nav">
          <button type="button" className="mp-sl-nb mp-sl-nb--strong" onClick={() => void endShop(false)} data-testid="shop-done">
            {t('shop.done')}
          </button>
          {awake && (
            <span className="mp-sl-awake" role="status" data-testid="shop-awake">
              <Icon name="sun" size={16} />
              {t('shop.awake')}
            </span>
          )}
        </div>
        <div className="mp-sl-head">
          <h1 tabIndex={-1} className="mp-num" data-testid="shop-left">
            {t('shop.left', { count: open.length })}
          </h1>
          <p className="mp-num" data-testid="shop-progress">
            {t('shop.progress', { done: basket.length, total })}
          </p>
          <Meter value={total === 0 ? 0 : basket.length / total} label={t('shop.progress', { done: basket.length, total })} />
        </div>
        {groups.map((g) => (
          <section key={g.categoryId} aria-label={text.aisle(g.categoryId)}>
            <h2 className="mp-sl-sec">
              <span>{text.aisle(g.categoryId)}</span>
              <span className="mp-num">{g.lines.length}</span>
            </h2>
            <div className="mp-sl-grp">
              {g.lines.map((l) => (
                <ShopRow key={l.id} line={l} text={text} onTick={(el) => void tick(l, el)} />
              ))}
            </div>
          </section>
        ))}
        {basket.length > 0 && (
          <section aria-label={t('section.basket')}>
            <h2 className="mp-sl-sec">
              <span>{t('section.basket')}</span>
              <span className="mp-num">{basket.length}</span>
            </h2>
            <div className="mp-sl-grp" data-testid="shop-basket">
              {basket.map((l) => (
                <ShopRow key={l.id} line={l} text={text} onTick={(el) => void tick(l, el)} />
              ))}
            </div>
          </section>
        )}
        <p className="mp-sl-foot">{t('shop.hint')}</p>
        <div className="mp-sl-bar">
          <button type="button" className="mp-sl-btn" onClick={() => void endShop(true)} data-testid="shop-finish">
            {t('shop.finish')}
          </button>
        </div>
        {sheets}
      </div>
    );
  }

  /* ---------------------------------------------------------------- plan */
  const open = lines.filter((l) => !l.checked && !l.leftOut);
  const basket = lines.filter((l) => l.checked && !l.leftOut);
  const leftOut = lines.filter((l) => l.leftOut);
  type PlanSection = { key: string; section: ShoppingSection; bagId: string | null; lines: ShoppingLine[] };
  const sections = SECTION_ORDER.flatMap((s): PlanSection[] => {
    if (s === 'bag') {
      const ids = [...new Set(open.filter((l) => l.section === 'bag').map((l) => l.bagId))];
      return ids.map((bagId) => ({ key: `bag:${bagId ?? ''}`, section: s, bagId, lines: open.filter((l) => l.section === 'bag' && l.bagId === bagId) }));
    }
    const ls = open.filter((l) => l.section === s);
    return s === 'yours' || ls.length > 0 ? [{ key: s, section: s, bagId: null as string | null, lines: ls }] : [];
  });
  const empty = lines.length === 0;
  const head = list.starter ? t('starter.count') : t('follows');
  const notToBuy = list.notToBuy.map((e) => text.ctx.t(`presets:${e.labelKey}`));

  const sectionTitle = (s: ShoppingSection, bagId: string | null): { title: string; hint: ReactNode } => {
    switch (s) {
      case 'yours':
        return { title: t('section.yours'), hint: null };
      case 'reach':
        return { title: t('section.reach', { days: inventory.settings.targetDays }), hint: null };
      case 'replace':
        return { title: t('section.replace'), hint: t('section.replaceHint', { days: list.horizon }) };
      case 'essentials':
        return { title: t('section.essentials'), hint: null };
      case 'bag':
        return { title: t('section.bag', { bag: text.bagName(bagId) }), hint: t('section.bagHint') };
    }
  };

  return (
    <div className={`mp-sl${md ? ' md' : ''}`} ref={root} data-testid="shopping" data-mode="plan">
      <div className="mp-sl-nav">
        <button type="button" className="mp-sl-nb" onClick={props.onBack} data-testid="shopping-back">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
            <path d="m15 6-6 6 6 6" />
          </svg>
          {t('back')}
        </button>
        <span className="mp-sl-navend">
          <button type="button" className="mp-sl-nb mp-sl-nb--icon" aria-label={t('share.open')} onClick={() => setSheet('share')} data-testid="shopping-share">
            <Icon name="share" size={23} />
          </button>
          <button type="button" className="mp-sl-nb mp-sl-nb--icon" aria-label={t('add.row')} onClick={() => setSheet('add')} data-testid="shopping-add">
            <Icon name="plus" size={24} />
          </button>
        </span>
      </div>
      <div className="mp-sl-head">
        <h1 tabIndex={-1}>{t('title')}</h1>
        <p className="mp-num" data-testid="shopping-count">
          {`${t('count', { count: toBuy })} · ${head}`}
        </p>
      </div>
      {bags.length > 0 && (
        <ScopeControl
          testId="shopping-scope"
          label={t('scope.a11y')}
          fixed={[
            { value: 'all', label: tc('scope.all') },
            { value: 'home', label: tc('scope.atHome') },
          ]}
          bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: text.bagName(b.id) }))}
          value={scopeParam(scope)}
          onChange={(v) => {
            void ops.setShoppingMeta({ scope: v });
            setQuery({ scope: v });
          }}
          moreLabel={tc('scope.bags')}
          pickTitle={tc('scope.pick.title')}
          cancelLabel={tc('actions.cancel')}
        />
      )}
      {list.starter && !empty && (
        <p className="mp-sl-hint" data-testid="shopping-starter">
          {t('starter.hint', { days: inventory.settings.targetDays })}
        </p>
      )}
      {empty ? (
        <div className="mp-sl-empty" data-testid="shopping-empty">
          <span className="mp-sl-emptyic" aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 24 24">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          <h2>{t('empty.title')}</h2>
          <p className="mp-num">{t('empty.body', { days: inventory.settings.targetDays, horizon: list.horizon })}</p>
          <button type="button" className="mp-sl-btn mp-sl-btn--tonal" onClick={() => setSheet('add')} data-testid="shopping-empty-add">
            {t('add.row')}
          </button>
          <p className="mp-sl-foot">{t('empty.foot')}</p>
        </div>
      ) : (
        <>
          {sections.map((sec) => {
            const { title, hint } = sectionTitle(sec.section, sec.bagId);
            return (
              <section key={sec.key} aria-label={title} data-testid={`section-${sec.key}`}>
                <h2 className="mp-sl-sec">
                  <span>{title}</span>
                  <span className="mp-num">{hint ?? (sec.lines.length > 0 ? sec.lines.length : '')}</span>
                </h2>
                <div className="mp-sl-grp">
                  {sec.lines.map((l) => (
                    <PlanRow key={l.id} line={l} text={text} onTick={() => void tick(l)} onOpen={() => setQuery({ line: l.id })} />
                  ))}
                  {sec.section === 'yours' && (
                    <button type="button" className="mp-sl-addrow" onClick={() => setSheet('add')} data-testid="shopping-add-row">
                      <Icon name="plus" size={22} />
                      <span>{t('add.row')}</span>
                    </button>
                  )}
                </div>
              </section>
            );
          })}
          {basket.length > 0 && (
            <section aria-label={t('section.basket')} data-testid="section-basket">
              <h2 className="mp-sl-sec">
                <span>{t('section.basket')}</span>
                <span className="mp-num">{basket.length}</span>
              </h2>
              <div className="mp-sl-grp">
                {basket.map((l) => (
                  <PlanRow key={l.id} line={l} text={text} onTick={() => void tick(l)} onOpen={() => setQuery({ line: l.id })} />
                ))}
              </div>
            </section>
          )}
          {leftOut.length > 0 && (
            <section aria-label={t('section.leftOut')} data-testid="section-leftOut">
              <h2 className="mp-sl-sec">
                <span>{t('section.leftOut')}</span>
                <button
                  type="button"
                  className="mp-sl-link"
                  aria-expanded={showLeftOut}
                  onClick={() => setShowLeftOut((v) => !v)}
                  data-testid="left-out-toggle"
                >
                  {`${showLeftOut ? t('section.hide') : t('section.show')} (${leftOut.length})`}
                </button>
              </h2>
              {showLeftOut && (
                <div className="mp-sl-grp">
                  {leftOut.map((l) => (
                    <PlanRow key={l.id} line={l} text={text} onTick={() => void leaveOut(l, false)} onOpen={() => setQuery({ line: l.id })} />
                  ))}
                </div>
              )}
            </section>
          )}
          {notToBuy.length > 0 && (
            <p className="mp-sl-foot" data-testid="shopping-not-to-buy">
              {t(notToBuy.length === 1 ? 'foot.notToBuyOne' : 'foot.notToBuy', { names: formatList(notToBuy, 'and') })}{' '}
              <a
                href={essentialsPath({ location: scope.kind === 'bag' ? scope.bagId : (bags[0]?.id ?? null) })}
                onClick={(e) => {
                  e.preventDefault();
                  props.onNavigate(essentialsPath({ location: scope.kind === 'bag' ? scope.bagId : (bags[0]?.id ?? null) }));
                }}
              >
                {t(bags.length > 0 ? 'foot.openKit' : 'foot.openChecklist')}
              </a>
            </p>
          )}
          <p className="mp-sl-foot">{t('foot.rounding')}</p>
        </>
      )}
      {!empty && (
        <div className="mp-sl-bar">
          <button type="button" className="mp-sl-btn" onClick={() => void startShop()} data-testid="shop-start">
            <Icon name="cart" size={20} />
            {t('shop.start')}
          </button>
          {basket.length > 0 && (
            <button
              type="button"
              className="mp-sl-btn mp-sl-btn--tonal"
              onClick={() => props.onNavigate(shoppingBoughtPath())}
              data-testid="shopping-bought"
            >
              {t('bought.cta', { count: basket.length })}
            </button>
          )}
        </div>
      )}
      {sheets}
    </div>
  );
}

export function detailTitle(line: ShoppingLine, text: LineText, translate: unknown): string {
  const t = translate as (k: string) => string;
  if (line.gap) return t(line.gap.resource === 'water' ? 'detail.water' : line.gap.resource === 'food' ? 'detail.food' : 'detail.petFood');
  if (line.rep) return text.name(line);
  if (line.kind === 'manual' || line.kind === 'product') return t('detail.yoursTitle');
  return text.name(line);
}

/** A plan row: a 44 px tick and the line itself, which opens its details (SL 6). */
export function PlanRow({ line, text, onTick, onOpen }: { line: ShoppingLine; text: LineText; onTick(): void; onOpen(): void }) {
  const amount = text.amount(line);
  const sub = text.sub(line);
  const bag = line.rep?.urgentBagId ? text.bagName(line.rep.urgentBagId) : null;
  return (
    <div className={`mp-sl-row${line.checked ? ' done' : ''}`} data-testid={`line-${line.id}`}>
      <button
        type="button"
        className={`mp-sl-ck${line.checked ? ' on' : ''}`}
        role="checkbox"
        aria-checked={line.checked}
        aria-label={text.label(line)}
        onClick={onTick}
        data-testid={`tick-${line.id}`}
      >
        <i />
      </button>
      <button type="button" className="mp-sl-ln" onClick={onOpen} data-testid={`open-${line.id}`}>
        <span className="mp-sl-g">
          <span className="mp-sl-t">{text.name(line)}</span>
          {(sub || bag) && (
            <span className="mp-sl-d mp-num">
              {sub}
              {bag && (
                <span className="mp-sl-bagt">
                  <Icon name="bag" size={13} />
                  {bag}
                </span>
              )}
            </span>
          )}
        </span>
        {amount && (
          <span className="mp-sl-qt mp-num">
            <b>{amount.value}</b>
            <span>{amount.unit}</span>
          </span>
        )}
      </button>
    </div>
  );
}

/** In the shop the whole 72 px row is the checkbox (SL 7, SL 14 rule 1). */
function ShopRow({ line, text, onTick }: { line: ShoppingLine; text: LineText; onTick(el: HTMLElement): void }) {
  const amount = text.amount(line);
  const sub = line.checked ? '' : text.shopSub(line);
  return (
    <button
      type="button"
      className={`mp-sl-row mp-sl-row--big${line.checked ? ' done' : ''}`}
      role="checkbox"
      aria-checked={line.checked}
      aria-label={text.label(line)}
      onClick={(e) => onTick(e.currentTarget)}
      data-testid={`shop-${line.id}`}
      {...(line.checked ? {} : { 'data-open-row': true })}
    >
      <span className={`mp-sl-ck${line.checked ? ' on' : ''}`} aria-hidden="true">
        <i />
      </span>
      <span className="mp-sl-g">
        <span className="mp-sl-t">{text.name(line)}</span>
        {sub && <span className="mp-sl-d mp-num">{sub}</span>}
      </span>
      {amount && (
        <span className="mp-sl-qt mp-num">
          <b>{amount.value}</b>
          <span>{amount.unit}</span>
        </span>
      )}
    </button>
  );
}
