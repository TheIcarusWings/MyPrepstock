// SPDX-License-Identifier: GPL-3.0-only
// The essentials picker on the phone and the narrow web layout (docs/design/add-essentials.md E 5,
// artboards 80, 81, 86, 87, 88, 89): the head with the count and meter, the scope switch, search, the
// lines still to add in groups, "Have already", "Something not on the list" and the preset's foot.
// A line opens the add flow; its "more" button offers Add a new one, Scan its barcode, Link an item I
// have and Show what counts. Everything is local (E 13).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { IonActionSheet } from '@ionic/react';
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { pickerSections, searchLines, stillToAdd, type LinkCandidate } from '../../../domain/essentialsPicker';
import type { EssentialGroup } from '../../../domain/types';
import { formatDate, formatNumber } from '../../../i18n/format';
import { addKindPath, essentialsPath, inventoryItemPath, ROUTES, scanPath } from '../../../routes';
import { essentialIcon } from '../../components/essentialIcon';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import { ScopeControl } from '../../components/ScopeControl';
import { UndoToast } from '../../components/UndoToast';
import { useCategories } from '../../hooks/useInventory';
import { useLastCompletedKitReview } from '../../hooks/useKitReview';
import { useRepositories } from '../../hooks/useOperations';
import { useInventory } from '../../hooks/useInventory';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { getAppMode } from '../../theme/mode';
import { locationName } from '../item/format';
import { nextKitReviewDate } from '../settings/summary';
import { linkProduct, markOpenedFromPicker, takeLinkNotice } from './linking';
import { LinkSheet } from './LinkSheet';
import { hasCandidates, usePickerModel, type LineRow } from './model';
import './essentials.css';

export interface EssentialsScreenProps {
  /** The bag the picker is scoped to (`?location=`); `null` is At home. */
  bagId: string | null;
  /** Goes to a path in the app (the add flow, Scan, an item). */
  onNavigate(path: string): void;
  /** The scope switch: the same picker for another scope (replaces the entry). */
  onScope(bagId: string | null): void;
  /** The checklist has no line the flow can fill (E 8): leave for the plain add flow. */
  onNoLines(): void;
  /** Back in the nav. */
  onBack(): void;
  /** Bumped by the page each time it comes back on screen: focus goes to the first line to add. */
  returned?: number;
  /** Where the Undo toast goes: outside the scrolling content, at the bottom of the page. */
  toastHost?: HTMLElement | null;
}

interface Toast {
  id: number;
  message: string;
  productId: string;
}

/** "Rádio portátil in the Garage looks like this.": the product name in bold, no markup in the string. */
function boldName(text: string, mark: string, name: string): ReactNode {
  const [before = '', after = ''] = text.split(mark);
  return (
    <>
      {before}
      <b>{name}</b>
      {after}
    </>
  );
}

const MARK = '⁣';

export function EssentialsScreen(props: EssentialsScreenProps) {
  const { t, i18n } = useTranslation('essentials');
  const { t: tp } = useTranslation('presets');
  const { t: tc } = useTranslation('common');
  const mode = getAppMode();
  const model = usePickerModel(props.bagId);
  const inventory = useInventory();
  const categories = useCategories();
  const lastReview = useLastCompletedKitReview();
  const repositories = useRepositories();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<LineRow | null>(null);
  const [linking, setLinking] = useState<LineRow | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const bag = model?.view.bag ?? null;
  const tpAny = tp as unknown as (k: string) => string;

  // E 12: on opening, the title; on coming back from an add or a link, the first line to add.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!props.returned) return;
    const notice = takeLinkNotice();
    if (notice) setToast({ id: Date.now(), message: notice.message, productId: notice.productId });
    root.current?.querySelector<HTMLElement>('[data-first-unmet] .mp-es-line')?.focus({ preventScroll: true });
  }, [props.returned]);

  const sections = useMemo(() => (model ? pickerSections(model.view.statuses) : null), [model]);
  const hasLinkedLine = model ? model.view.statuses.some((s) => s.item.rule.kind === 'linkedProducts') : true;
  const { onNoLines } = props;
  useEffect(() => {
    if (model && !hasLinkedLine) onNoLines();
  }, [model, hasLinkedLine, onNoLines]);

  const go = useCallback(
    (path: string) => {
      markOpenedFromPicker(path);
      props.onNavigate(path);
    },
    [props],
  );

  const link = useCallback(
    async (row: LineRow, candidate: LinkCandidate) => {
      setLinking(null);
      setFailed(false);
      try {
        await linkProduct(repositories.products, candidate.product.id, row.item.id);
        setToast({ id: Date.now(), productId: candidate.product.id, message: t('link.toast', { name: candidate.product.name, label: row.label }) });
      } catch {
        setFailed(true);
      }
    },
    [repositories, t],
  );

  const undo = useCallback(async () => {
    const current = toast;
    setToast(null);
    if (!current) return;
    try {
      await linkProduct(repositories.products, current.productId, null);
    } catch {
      setFailed(true);
    }
  }, [toast, repositories]);

  if (!model || !sections || !inventory) {
    return (
      <div className="mp-es" data-testid="essentials-loading">
        <div className="mp-es-head">
          <h1 className="mp-es-title" ref={titleRef} tabIndex={-1}>
            {t('title')}
          </h1>
        </div>
        <div className="mp-es-grp" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="mp-es-row mp-es-row--skeleton">
              <span className="mp-es-ic" />
              <span className="mp-es-skel" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { view } = model;
  const left = stillToAdd(view.statuses);
  const allDone = left === 0;
  const location = bag?.id ?? null;
  const searching = query.trim() !== '';
  const results = searching ? searchLines(view.statuses, query, (item) => tpAny(item.labelKey), i18n.language) : [];
  const firstUnmet = sections.groups[0]?.lines[0]?.item.id ?? null;
  const nextReview = allDone && inventory ? nextKitReviewDate(inventory.settings, lastReview?.completedOn ?? null) : null;
  const preset = view.preset;
  const foot: string[] = [];
  if (bag) foot.push(t('bag.foot', { bag: locationName(bag) }));
  if (allDone) foot.push(t('allDone.spare'));
  if (preset.source) {
    foot.push(tpAny(bag ? `${preset.id}.kitBasedOn` : `${preset.id}.basedOn`));
    if (preset.disclaimerKey) foot.push(tpAny(preset.disclaimerKey));
  }

  const countText = bag
    ? t('bag.count', { met: formatNumber(view.met), total: formatNumber(view.total) })
    : t('count', { met: formatNumber(view.met), total: formatNumber(view.total) });
  const leftText = bag ? t('bag.left', { count: left }) : t('left', { count: left });

  const lineRow = (row: LineRow, options: { first?: boolean } = {}) => {
    const iconClass = row.state === 'missing' ? 'mp-es-ic mp-es-ic--missing' : 'mp-es-ic mp-es-ic--tint';
    const body = (
      <>
        <span className={iconClass} aria-hidden="true">
          <Icon name={essentialIcon(row.item)} size={22} />
        </span>
        <span className="mp-es-g">
          <span className="mp-es-t">{row.label}</span>
          <span className={`mp-es-d mp-es-num${row.segments ? ' mp-es-ppl' : ''}`}>
            {row.segments && (
              <span className="mp-es-pp" aria-hidden="true">
                {Array.from({ length: row.segments.total }, (_, i) => (
                  <i key={i} className={i < row.segments!.filled ? 'mp-es-pp--f' : undefined} />
                ))}
              </span>
            )}
            {row.text}
          </span>
          {row.elsewhere && <span className="mp-es-d mp-es-num">{row.elsewhere}</span>}
        </span>
        {row.state === 'done' && (
          <span className="mp-es-badge">
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            {t(bag ? 'state.packed' : 'state.done')}
          </span>
        )}
      </>
    );
    if (row.target) {
      return (
        <a
          key={row.item.id}
          className="mp-es-row mp-es-line mp-es-line--target"
          href={row.path}
          data-testid={`es-line-${row.item.id}`}
          data-state={row.state}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            props.onNavigate(row.path);
          }}
        >
          {body}
          <span className="mp-es-ch" aria-hidden="true">
            <Chevron />
          </span>
        </a>
      );
    }
    return (
      <Fragment key={row.item.id}>
        <div className="mp-es-row" data-testid={`es-line-${row.item.id}`} data-state={row.state} {...(options.first ? { 'data-first-unmet': '' } : {})}>
          <a
            className="mp-es-line"
            href={row.path}
            data-testid={`es-open-${row.item.id}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              go(row.path);
            }}
          >
            {body}
          </a>
          <button
            type="button"
            className="mp-es-more"
            aria-haspopup="menu"
            aria-label={t('more.a11y', { label: row.label })}
            data-testid={`es-more-${row.item.id}`}
            onClick={() => setMenu(row)}
          >
            <Dots vertical={mode === 'md'} />
          </button>
        </div>
        {row.suggestion && (
          <div className="mp-es-sug" role="note" data-testid={`es-suggest-${row.item.id}`}>
            <LinkGlyph />
            <p>
              {boldName(
                t('suggest.text', { name: MARK, location: row.suggestion.location }),
                MARK,
                row.suggestion.candidate.product.name,
              )}
            </p>
            <button
              type="button"
              aria-label={t('suggest.a11y', { name: row.suggestion.candidate.product.name, label: row.label })}
              data-testid={`es-suggest-link-${row.item.id}`}
              onClick={() => row.suggestion && void link(row, row.suggestion.candidate)}
            >
              {t('suggest.link')}
            </button>
          </div>
        )}
      </Fragment>
    );
  };

  const groupTitle = (group: EssentialGroup) => tpAny(`groups.${group}`);

  const menuButtons = menu
    ? [
        { text: t('more.add'), handler: () => go(menu.path), htmlAttributes: { 'data-testid': 'es-menu-add' } },
        {
          text: t('more.scan'),
          handler: () => go(scanPath(mode, { essential: menu.item.id, location })),
          htmlAttributes: { 'data-testid': 'es-menu-scan' },
        },
        ...(hasCandidates(menu)
          ? [{ text: t('more.link'), handler: () => setLinking(menu), htmlAttributes: { 'data-testid': 'es-menu-link' } }]
          : []),
        ...(menu.state === 'done' && menu.linked.length > 0
          ? [
              {
                text: t('more.show'),
                handler: () =>
                  props.onNavigate(
                    menu.linked.length === 1 && menu.linked[0]
                      ? inventoryItemPath(menu.linked[0].id)
                      : `${ROUTES.inventory}?view=checklist`,
                  ),
                htmlAttributes: { 'data-testid': 'es-menu-show' },
              },
            ]
          : []),
        { text: tc('actions.cancel'), role: 'cancel' as const },
      ]
    : [];

  return (
    <div className="mp-es" ref={root} data-testid="essentials" data-scope={bag ? 'bag' : 'home'}>
      <div className="mp-es-head">
        <h1 className="mp-es-title" ref={titleRef} tabIndex={-1} data-testid="essentials-title">
          {t('title')}
        </h1>
        {allDone ? (
          <div className="mp-es-alldone" role="status" data-testid="es-all-done">
            <span className="mp-es-alldone__tick" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            </span>
            <span className="mp-es-g">
              <span className="mp-es-t mp-es-t--strong">{t('allDone.title', { count: view.total })}</span>
              <span className="mp-es-d">
                {nextReview ? t('allDone.review', { date: formatDate(nextReview) }) : t('allDone.sub')}
              </span>
            </span>
          </div>
        ) : (
          <>
            <div className="mp-es-counts" role="status" data-testid="essentials-count">
              <span className="mp-es-num mp-es-counts__met">{countText}</span>
              <span className="mp-es-num mp-es-counts__left">{leftText}</span>
            </div>
            <Meter value={view.total > 0 ? view.met / view.total : 0} label={countText} />
          </>
        )}
      </div>

      {view.kitBags.length > 0 && (
        <ScopeControl
          testId="essentials-scope"
          label={t('scope.a11y')}
          fixed={[{ value: 'home', label: t('scope.home') }]}
          bags={view.kitBags.map((b) => ({ value: `bag:${b.id}`, label: locationName(b) }))}
          value={bag ? `bag:${bag.id}` : 'home'}
          onChange={(v) => props.onScope(v.startsWith('bag:') ? v.slice(4) : null)}
          moreLabel={tc('scope.bags')}
          pickTitle={tc('scope.pick.title')}
          cancelLabel={tc('actions.cancel')}
        />
      )}

      {bag && (
        <section className="mp-es-grp mp-es-bagcard" aria-label={locationName(bag)} data-testid="es-bag-card">
          <ImageSlot id="goBag" size="tile" decorative photo />
          <span className="mp-es-g">
            <span className="mp-es-t mp-es-t--strong">{locationName(bag)}</span>
            <span className="mp-es-d">{tpAny(preset.kitNameKey)}</span>
          </span>
        </section>
      )}

      <div className="mp-es-searchrow">
        <label className="mp-es-search" htmlFor={searchId}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={t(bag ? 'search.bagLabel' : 'search.label')}
            aria-label={t(bag ? 'search.bagLabel' : 'search.label')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            data-testid="essentials-search"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {searching && (
          <button type="button" className="mp-es-txbtn" onClick={() => setQuery('')} data-testid="essentials-search-cancel">
            {tc('actions.cancel')}
          </button>
        )}
      </div>

      {searching ? (
        <>
          <h2 className="mp-es-sec">
            <span>{t('search.onList')}</span>
            <span className="mp-es-sec__count mp-es-num" role="status" data-testid="es-matches">
              {t('search.matches', { count: results.length })}
            </span>
          </h2>
          <div className="mp-es-grp" data-testid="es-results">
            {results.length > 0 ? (
              results.map((s) => {
                const row = model.byId.get(s.item.id);
                return row ? lineRow(row) : null;
              })
            ) : (
              <p className="mp-es-none" data-testid="es-no-match">
                {t('search.none', { text: query.trim() })}
              </p>
            )}
          </div>
          <h2 className="mp-es-sec">
            <span>{t('search.elseTitle')}</span>
          </h2>
          <div className="mp-es-grp">
            <LinkRow
              icon="clipboard"
              title={t('search.addNormal', { text: query.trim() })}
              sub={t('search.addNormalSub')}
              path={addKindPath('item', { name: query, location })}
              onNavigate={props.onNavigate}
              testId="es-add-normal"
            />
            <LinkRow icon="scan" title={t('search.scan')} path={scanPath(mode, { location })} onNavigate={props.onNavigate} testId="es-search-scan" />
          </div>
        </>
      ) : (
        <>
          {sections.groups.map(({ group, lines }) => (
            <section key={group} data-testid={`es-group-${group}`}>
              <h2 className="mp-es-sec">
                <span>{groupTitle(group)}</span>
                {group === 'supplies' && <span className="mp-es-sec__count">{t('group.counted')}</span>}
              </h2>
              <div className="mp-es-grp">
                {lines.map((s) => {
                  const row = model.byId.get(s.item.id);
                  return row ? lineRow(row, { first: s.item.id === firstUnmet }) : null;
                })}
              </div>
            </section>
          ))}
          {sections.have.length > 0 && (
            <section data-testid="es-have">
              <h2 className="mp-es-sec">
                <span>{t(bag ? 'group.packed' : 'group.have')}</span>
                <span className="mp-es-sec__count mp-es-num">{formatNumber(sections.have.length)}</span>
              </h2>
              <div className="mp-es-grp">
                {sections.have.map((s) => {
                  const row = model.byId.get(s.item.id);
                  return row ? lineRow(row) : null;
                })}
              </div>
            </section>
          )}
          <div className="mp-es-grp mp-es-grp--gap">
            <LinkRow
              icon="scan"
              title={t('else.title')}
              sub={bag ? t('else.bagSub', { bag: locationName(bag) }) : t('else.sub')}
              path={scanPath(mode, { location })}
              onNavigate={props.onNavigate}
              testId="es-else"
            />
          </div>
        </>
      )}

      {failed && (
        <p className="mp-es-error" role="alert" data-testid="es-error">
          {t('link.failed')}
        </p>
      )}
      {foot.length > 0 && !searching && <p className="mp-es-foot" data-testid="es-foot">{foot.join(' ')}</p>}

      <IonActionSheet
        isOpen={menu !== null}
        header={menu?.label}
        onDidDismiss={() => setMenu(null)}
        buttons={menuButtons}
      />
      {linking && (
        <LinkSheet
          label={linking.label}
          candidates={linking.candidates}
          categories={categories ?? []}
          locations={model.locations}
          categoryId={linking.item.categoryId}
          onLink={(c) => void link(linking, c)}
          onAddNew={() => {
            const path = linking.path;
            setLinking(null);
            go(path);
          }}
          onClose={() => setLinking(null)}
        />
      )}
      {toast &&
        (() => {
          const node = (
            <UndoToast
              key={toast.id}
              message={toast.message}
              actionLabel={tc('actions.undo')}
              onAction={() => void undo()}
              onDismiss={() => setToast(null)}
            />
          );
          return props.toastHost ? createPortal(node, props.toastHost) : node;
        })()}
    </div>
  );
}

/** A plain row that leads somewhere: "Something not on the list", the search's two rows. */
function LinkRow(props: {
  icon: 'scan' | 'clipboard';
  title: string;
  sub?: string;
  path: string;
  onNavigate(path: string): void;
  testId: string;
}) {
  return (
    <a
      className="mp-es-row mp-es-line mp-es-line--plain"
      href={props.path}
      data-testid={props.testId}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        props.onNavigate(props.path);
      }}
    >
      <span className="mp-es-ic mp-es-ic--tint" aria-hidden="true">
        <Icon name={props.icon} size={22} />
      </span>
      <span className="mp-es-g">
        <span className="mp-es-t">{props.title}</span>
        {props.sub && <span className="mp-es-d">{props.sub}</span>}
      </span>
      <span className="mp-es-ch" aria-hidden="true">
        <Chevron />
      </span>
    </a>
  );
}

export function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Dots({ vertical }: { vertical: boolean }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" strokeWidth="2.6">
      <path d={vertical ? 'M12 5h.01M12 12h.01M12 19h.01' : 'M5 12h.01M12 12h.01M19 12h.01'} />
    </svg>
  );
}

export function LinkGlyph() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  );
}

/** The picker's path for a scope (used by the page and the desktop dialog). */
export const pickerPath = (bagId: string | null): string => essentialsPath({ location: bagId });
