// SPDX-License-Identifier: GPL-3.0-only
// The essentials picker (docs/design/add-essentials.md E 5, E 9; artboards 80, 81, 86 to 90): the
// count and meter, the scope switch, search, the lines still to add in groups, "Have already",
// "Something not on the list" and the preset's foot. On the phone a line opens the add flow and its
// "more" button offers Add a new one, Scan its barcode, Link an item I have and Show what counts. On
// the desktop dialog (`desk`) the list is a listbox (arrow keys, Home, End) and the selected line has
// its actions in a column on the right: Add this (Enter), Scan its barcode (B), Link an item I have
// (L); `/` returns to the search. Everything is local (E 13).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  pickerSections,
  searchLines,
  stillToAdd,
  type LinkCandidate,
} from '../../../domain/essentialsPicker';
import { nextReviewDate } from '../../../domain/kitReview';
import { formatDate, formatNumber } from '../../../i18n/format';
import { addKindPath, inventoryItemPath, ROUTES, scanPath, shoppingPath } from '../../../routes';
import { essentialIcon } from '../../components/essentialIcon';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import { ScopeControl } from '../../components/ScopeControl';
import { UndoToast } from '../../components/UndoToast';
import { shortcutsEnabled } from '../../desktop/prefs';
import { useCategories, useInventory } from '../../hooks/useInventory';
import { useLastCompletedKitReview } from '../../hooks/useKitReview';
import { useRepositories } from '../../hooks/useOperations';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { isTypingTarget } from '../../shortcuts/guard';
import { getAppMode } from '../../theme/mode';
import { localDateOfInstant, locationName } from '../item/format';
import { linkProduct, markOpenedFromPicker, setScanLine, takeLinkNotice } from './linking';
import { LinkSheet } from './LinkSheet';
import { MoreMenu } from './MoreMenu';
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
  /** Bumped by the page each time it comes back on screen: focus goes to the first line to add. */
  returned?: number;
  /** Where the Undo toast goes: outside the scrolling content, at the bottom of the page. */
  toastHost?: HTMLElement | null;
  /** The desktop dialog (artboard 90): its title row, drawn here so it has the strings. */
  desk?: { head: (title: string) => ReactNode };
}

const MARK = '⁣';
const svg = (d: string, size = 18) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <path d={d} />
  </svg>
);
const CHEVRON = 'm9 6 6 6-6 6';
const TICK = 'm5 12.5 4.5 4.5L19 7.5';

export function EssentialsScreen(props: EssentialsScreenProps) {
  const { bagId, onNavigate, onNoLines } = props;
  const desk = props.desk !== undefined;
  const { t, i18n } = useTranslation('essentials');
  const { t: tp } = useTranslation('presets');
  const { t: tc } = useTranslation('common');
  const tpAny = tp as unknown as (k: string) => string;
  const mode = getAppMode();
  const model = usePickerModel(bagId);
  const inventory = useInventory();
  const categories = useCategories();
  const lastReview = useLastCompletedKitReview();
  const repositories = useRepositories();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<LineRow | null>(null);
  const [linking, setLinking] = useState<LineRow | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string; productId: string } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();

  // E 12: on opening, the title (desktop: the search); after an add or a link, the first line to add.
  // IonModal moves focus into the dialog after it presents, so the desktop sets it again then.
  const loaded = model !== undefined;
  useEffect(() => {
    const focus = () =>
      (desk ? search.current : root.current?.querySelector<HTMLElement>('h1'))?.focus({
        preventScroll: true,
      });
    const timers = (desk ? [0, 60, 250, 500] : [0]).map((ms) => window.setTimeout(focus, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [desk, loaded]);
  useEffect(() => {
    if (!props.returned) return;
    const notice = takeLinkNotice();
    if (notice) setToast({ id: Date.now(), ...notice });
    root.current?.querySelector<HTMLElement>('[data-first] a')?.focus({ preventScroll: true });
  }, [props.returned]);

  const lines = model?.view.statuses;
  const noLines = lines !== undefined && !lines.some((s) => s.item.rule.kind === 'linkedProducts');
  useEffect(() => {
    if (noLines) onNoLines();
  }, [noLines, onNoLines]);

  const searching = query.trim() !== '';
  const sections = useMemo(() => (lines ? pickerSections(lines) : null), [lines]);
  const results = useMemo(
    () =>
      lines && searching
        ? searchLines(lines, query, (item) => tpAny(item.labelKey), i18n.language)
        : [],
    [lines, searching, query, tpAny, i18n.language],
  );

  if (!model || !sections || !inventory)
    return <div className="mp-es" data-testid="essentials-loading" />;

  const { view } = model;
  const bag = view.bag;
  const location = bag?.id ?? null;
  const left = stillToAdd(view.statuses);
  const rowOf = (itemId: string) => model.byId.get(itemId) as LineRow;
  // The lines in the order they show, for the keyboard and "first to add".
  const groups: Array<{ key: string; title: ReactNode; rows: LineRow[] }> = searching
    ? [
        {
          key: 'results',
          title: (
            <>
              {t('search.onList')}
              <span role="status" data-testid="es-matches">
                {t('search.matches', { count: results.length })}
              </span>
            </>
          ),
          rows: results.map((s) => rowOf(s.item.id)),
        },
      ]
    : [
        ...sections.groups.map((g) => ({
          key: g.group,
          title:
            g.group === 'supplies' ? (
              <>
                {tpAny('groups.supplies')}
                <span>{t('group.counted')}</span>
              </>
            ) : (
              tpAny(`groups.${g.group}`)
            ),
          rows: g.lines.map((s) => rowOf(s.item.id)),
        })),
        ...(sections.have.length > 0
          ? [
              {
                key: 'have',
                title: (
                  <>
                    {t(bag ? 'group.packed' : 'group.have')}
                    <span>{formatNumber(sections.have.length)}</span>
                  </>
                ),
                rows: sections.have.map((s) => rowOf(s.item.id)),
              },
            ]
          : []),
      ];
  const ordered = groups.flatMap((g) => g.rows);
  const firstUnmet = sections.groups[0]?.lines[0]?.item.id;
  const current = desk ? (ordered.find((r) => r.item.id === selected) ?? ordered[0] ?? null) : null;

  const go = (path: string) => {
    markOpenedFromPicker(path);
    onNavigate(path);
  };
  const scanFor = (row: LineRow | null) =>
    scanPath(mode, row && !row.target ? { essential: row.item.id, location } : { location });
  /** "Scan its barcode" on a line: the scanner links what it reads to this line until it is left. */
  const goScan = (row: LineRow) => {
    setScanLine(row.target ? null : row.item.id);
    go(scanFor(row));
  };
  const link = async (row: LineRow, candidate: LinkCandidate) => {
    setLinking(null);
    setFailed(false);
    try {
      await linkProduct(repositories.products, candidate.product.id, row.item.id);
      setToast({
        id: Date.now(),
        productId: candidate.product.id,
        message: t('link.toast', { name: candidate.product.name, label: row.label }),
      });
    } catch {
      setFailed(true);
    }
  };
  const undo = (productId: string) => {
    setToast(null);
    linkProduct(repositories.products, productId, null).catch(() => setFailed(true));
  };
  const click = (path: string, run: () => void = () => go(path)) => ({
    href: path,
    onClick: (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      run();
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (!desk || linking || menu || e.ctrlKey || e.altKey || e.metaKey) return;
    const typing = isTypingTarget(e.target);
    const i = current ? ordered.indexOf(current) : -1;
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: ordered.length - 1 }[e.key];
    if (to !== undefined && !(typing && (e.key === 'Home' || e.key === 'End'))) {
      e.preventDefault();
      const row = ordered[Math.max(0, Math.min(ordered.length - 1, to))];
      if (row) setSelected(row.item.id);
      return;
    }
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON' && current) {
      e.preventDefault();
      go(current.path);
      return;
    }
    if (typing || !shortcutsEnabled()) return;
    const key = e.key.toLowerCase();
    if (key === '/') search.current?.focus();
    else if (key === 'b' && current && !current.target) goScan(current);
    else if (key === 'l' && current && hasCandidates(current)) setLinking(current);
    else return;
    e.preventDefault();
  };

  const body = (row: LineRow) => (
    <>
      <span className={`mp-es-ic${row.state === 'missing' ? ' mp-es-ic--miss' : ''}`}>
        <Icon name={essentialIcon(row.item)} size={desk ? 18 : 22} />
      </span>
      <span className="mp-es-g">
        <span className="mp-es-t">{row.label}</span>
        <span className="mp-es-d">
          {row.segments && (
            <span className="mp-es-pp" aria-hidden="true">
              {Array.from({ length: row.segments.total }, (_, n) => (
                <i key={n} className={n < row.segments!.filled ? 'on' : undefined} />
              ))}
            </span>
          )}
          {row.text}
        </span>
        {row.elsewhere && <span className="mp-es-d">{row.elsewhere}</span>}
      </span>
      {row.state === 'done' && (
        <span className="mp-es-badge">
          {svg(TICK, 14)}
          {t(bag ? 'state.packed' : 'state.done')}
        </span>
      )}
    </>
  );

  const lineRow = (row: LineRow) => {
    const testId = `es-line-${row.item.id}`;
    if (desk) {
      const on = current === row;
      return (
        <div
          key={row.item.id}
          id={`${id}-${row.item.id}`}
          role="option"
          aria-selected={on}
          className={`mp-es-row${on ? ' mp-es-row--on' : ''}`}
          data-testid={testId}
          data-state={row.state}
          onClick={() => setSelected(row.item.id)}
          onDoubleClick={() => go(row.path)}
        >
          {body(row)}
        </div>
      );
    }
    if (row.target) {
      return (
        <a
          key={row.item.id}
          className="mp-es-row mp-es-line"
          data-testid={testId}
          data-state={row.state}
          {...click(row.path, () => onNavigate(row.path))}
        >
          {body(row)}
          {svg(CHEVRON)}
        </a>
      );
    }
    const sug = row.suggestion;
    return (
      <div key={row.item.id}>
        <div
          className="mp-es-row"
          data-testid={testId}
          data-state={row.state}
          {...(row.item.id === firstUnmet ? { 'data-first': '' } : {})}
        >
          <a className="mp-es-line" data-testid={`es-open-${row.item.id}`} {...click(row.path)}>
            {body(row)}
          </a>
          <button
            type="button"
            className="mp-es-more"
            aria-haspopup="menu"
            aria-label={t('more.a11y', { label: row.label })}
            data-testid={`es-more-${row.item.id}`}
            onClick={() => setMenu(row)}
          >
            {svg(
              mode === 'md' ? 'M12 5h.01M12 12h.01M12 19h.01' : 'M5 12h.01M12 12h.01M19 12h.01',
              22,
            )}
          </button>
        </div>
        {sug && (
          <div className="mp-es-sug" role="note" data-testid={`es-suggest-${row.item.id}`}>
            <p>
              {t('suggest.text', { name: MARK, location: sug.location })
                .split(MARK)
                .flatMap((part, n) =>
                  n === 0 ? [part] : [<b key={n}>{sug.candidate.product.name}</b>, part],
                )}
            </p>
            <button
              type="button"
              aria-label={t('suggest.a11y', { name: sug.candidate.product.name, label: row.label })}
              onClick={() => void link(row, sug.candidate)}
            >
              {t('suggest.link')}
            </button>
          </div>
        )}
      </div>
    );
  };

  const plain = (
    testId: string,
    icon: 'scan' | 'clipboard',
    title: string,
    sub: string | null,
    path: string,
  ) => (
    <a
      className="mp-es-row mp-es-line"
      data-testid={testId}
      {...click(path, () => onNavigate(path))}
    >
      <span className="mp-es-ic">
        <Icon name={icon} size={22} />
      </span>
      <span className="mp-es-g">
        <span className="mp-es-t">{title}</span>
        {sub && <span className="mp-es-d">{sub}</span>}
      </span>
      {svg(CHEVRON)}
    </a>
  );

  const done = left === 0;
  const counts = bag
    ? t('bag.count', { met: formatNumber(view.met), total: formatNumber(view.total) })
    : t('count', { met: formatNumber(view.met), total: formatNumber(view.total) });
  const preset = view.preset;
  const nextReview =
    done && inventory.settings.kitReviewEnabled
      ? nextReviewDate(
          lastReview ? [lastReview] : [],
          inventory.settings.onboardingCompletedAt
            ? localDateOfInstant(inventory.settings.onboardingCompletedAt)
            : null,
          inventory.settings.kitReviewIntervalMonths,
        )
      : null;
  const foot = [
    ...(bag ? [t('bag.foot', { bag: locationName(bag) })] : []),
    ...(done ? [t('allDone.spare')] : []),
    ...(preset.source
      ? [
          tpAny(bag ? `${preset.id}.kitBasedOn` : `${preset.id}.basedOn`),
          ...(preset.disclaimerKey ? [tpAny(preset.disclaimerKey)] : []),
        ]
      : []),
  ].join(' ');
  const searchLabel = t(bag ? 'search.bagLabel' : 'search.label');
  const list = (
    <div
      className="mp-es-list-wrap"
      {...(desk
        ? {
            role: 'listbox',
            tabIndex: 0,
            'aria-label': searchLabel,
            'aria-activedescendant': current ? `${id}-${current.item.id}` : undefined,
          }
        : {})}
      data-testid="es-list"
    >
      {groups.map((g) => (
        <section
          key={g.key}
          data-testid={`es-group-${g.key}`}
          {...(desk ? { role: 'group', 'aria-labelledby': `${id}-${g.key}` } : {})}
        >
          {desk ? (
            <div className="mp-es-sec" id={`${id}-${g.key}`}>
              {g.title}
            </div>
          ) : (
            <h2 className="mp-es-sec">{g.title}</h2>
          )}
          <div
            className="mp-es-grp"
            data-testid={
              g.key === 'results' ? 'es-results' : g.key === 'have' ? 'es-have' : undefined
            }
          >
            {g.rows.length > 0 ? (
              g.rows.map(lineRow)
            ) : (
              <p className="mp-es-none" data-testid="es-no-match">
                {t('search.none', { text: query.trim() })}
              </p>
            )}
          </div>
        </section>
      ))}
    </div>
  );

  return (
    <>
      {props.desk?.head(t('title'))}
      <div
        className={`mp-es${desk ? ' mp-es--desk' : ''}`}
        ref={root}
        onKeyDown={onKeyDown}
        data-testid="essentials"
        data-scope={bag ? 'bag' : 'home'}
      >
        <div className="mp-es-main">
          <div className="mp-es-head">
            {!desk && (
              <h1 tabIndex={-1} data-testid="essentials-title">
                {t('title')}
              </h1>
            )}
            {done ? (
              <div className="mp-es-done" role="status" data-testid="es-all-done">
                <span className="mp-es-ic">{svg(TICK, 22)}</span>
                <span className="mp-es-g">
                  <span className="mp-es-t">{t('allDone.title', { count: view.total })}</span>
                  <span className="mp-es-d">
                    {nextReview
                      ? t('allDone.review', { date: formatDate(nextReview) })
                      : t('allDone.sub')}
                  </span>
                </span>
              </div>
            ) : (
              <>
                <div className="mp-es-counts" role="status" data-testid="essentials-count">
                  <b>{counts}</b>
                  <span>{bag ? t('bag.left', { count: left }) : t('left', { count: left })}</span>
                </div>
                <Meter value={view.total > 0 ? view.met / view.total : 0} label={counts} />
              </>
            )}
            {/* docs/design/shopping-list.md SL 4 entry 4 (artboard 132). */}
            {model.onList > 0 && (
              <a
                className="mp-es-onlist"
                href={shoppingPath()}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(shoppingPath());
                }}
                data-testid="es-shopping-note"
              >
                <span>{t('shopping.note', { count: model.onList })}</span>
                <b>{t('shopping.open')}</b>
              </a>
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
          {bag && !desk && (
            <section
              className="mp-es-grp mp-es-bag"
              aria-label={locationName(bag)}
              data-testid="es-bag-card"
            >
              <ImageSlot id="goBag" size="tile" decorative photo />
              <span className="mp-es-g">
                <span className="mp-es-t">{locationName(bag)}</span>
                <span className="mp-es-d">{tpAny(preset.kitNameKey)}</span>
              </span>
            </section>
          )}
          <div className="mp-es-search">
            <label>
              {svg('M16 16l4 4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0')}
              <input
                ref={search}
                type="search"
                value={query}
                placeholder={searchLabel}
                aria-label={searchLabel}
                autoComplete="off"
                data-testid="essentials-search"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(null);
                }}
              />
              {desk && <kbd className="mp-key">/</kbd>}
            </label>
            {searching && (
              <button
                type="button"
                className="mp-es-btn mp-es-btn--text"
                onClick={() => setQuery('')}
              >
                {tc('actions.cancel')}
              </button>
            )}
          </div>
          {list}
          {searching && !desk && (
            <>
              <h2 className="mp-es-sec">{t('search.elseTitle')}</h2>
              <div className="mp-es-grp">
                {plain(
                  'es-add-normal',
                  'clipboard',
                  t('search.addNormal', { text: query.trim() }),
                  t('search.addNormalSub'),
                  addKindPath('item', { name: query, location }),
                )}
                {plain(
                  'es-search-scan',
                  'scan',
                  t('search.scan'),
                  null,
                  scanPath(mode, { location }),
                )}
              </div>
            </>
          )}
          {!searching && !desk && (
            <div className="mp-es-grp mp-es-gap">
              {plain(
                'es-else',
                'scan',
                t('else.title'),
                bag ? t('else.bagSub', { bag: locationName(bag) }) : t('else.sub'),
                scanPath(mode, { location }),
              )}
            </div>
          )}
          {failed && (
            <p className="mp-es-foot" role="alert">
              {t('link.failed')}
            </p>
          )}
          {foot && !searching && (
            <p className="mp-es-foot" data-testid="es-foot">
              {desk ? `${counts}. ${foot}` : foot}
            </p>
          )}
        </div>
        {current && (
          <aside className="mp-es-side" aria-label={current.label} data-testid="es-selected">
            <div className="mp-es-row">
              {current.item.illustrationId ? (
                <ImageSlot id={current.item.illustrationId} size="tileL" decorative photo />
              ) : (
                <span className="mp-es-ic mp-es-tile">
                  <Icon name={essentialIcon(current.item)} size={44} />
                </span>
              )}
              <span className="mp-es-g">
                <h3>{current.label}</h3>
                <span className="mp-es-d">
                  {current.target
                    ? current.text
                    : t('desktop.need', {
                        needed: formatNumber(current.status.needed),
                        have: formatNumber(current.status.have),
                      })}
                </span>
              </span>
            </div>
            <button
              type="button"
              className="mp-desk-btn mp-desk-btn--primary"
              onClick={() => go(current.path)}
              data-testid="es-add-this"
            >
              {current.target ? t('search.scan') : t('desktop.add')}
              <kbd className="mp-key">Enter</kbd>
            </button>
            {!current.target && (
              <button
                type="button"
                className="mp-desk-btn"
                onClick={() => goScan(current)}
                data-testid="es-scan-this"
              >
                {t('more.scan')}
                <kbd className="mp-key">B</kbd>
              </button>
            )}
            {hasCandidates(current) && (
              <button
                type="button"
                className="mp-desk-btn"
                onClick={() => setLinking(current)}
                data-testid="es-link-this"
              >
                {t('more.link')}
                <kbd className="mp-key">L</kbd>
              </button>
            )}
            <a
              className="mp-desk-btn mp-desk-btn--text mp-es-else"
              data-testid="es-else"
              {...click(scanFor(null), () => onNavigate(scanFor(null)))}
            >
              {t('else.title')}
              {svg(CHEVRON, 16)}
            </a>
            <p className="mp-es-d">{t('desktop.keys')}</p>
          </aside>
        )}
        {menu && (
          <MoreMenu
            title={menu.label}
            cancelLabel={tc('actions.cancel')}
            onClose={() => setMenu(null)}
            actions={[
              { id: 'add', label: t('more.add'), run: () => go(menu.path) },
              { id: 'scan', label: t('more.scan'), run: () => goScan(menu) },
              ...(hasCandidates(menu)
                ? [{ id: 'link', label: t('more.link'), run: () => setLinking(menu) }]
                : []),
              ...(menu.state === 'done' && menu.linked[0]
                ? [
                    {
                      id: 'show',
                      label: t('more.show'),
                      run: () =>
                        onNavigate(
                          menu.linked.length === 1
                            ? inventoryItemPath(menu.linked[0]!.id)
                            : `${ROUTES.inventory}?view=checklist`,
                        ),
                    },
                  ]
                : []),
            ]}
          />
        )}
        {linking && (
          <LinkSheet
            label={linking.label}
            candidates={linking.candidates}
            categories={categories ?? []}
            locations={model.locations}
            categoryId={linking.item.categoryId}
            onLink={(c) => void link(linking, c)}
            onAddNew={() => {
              setLinking(null);
              go(linking.path);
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
                onAction={() => undo(toast.productId)}
                onDismiss={() => setToast(null)}
              />
            );
            return props.toastHost ? createPortal(node, props.toastHost) : node;
          })()}
      </div>
    </>
  );
}
