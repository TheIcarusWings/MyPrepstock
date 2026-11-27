// SPDX-License-Identifier: GPL-3.0-only
// The essentials picker as a desktop dialog body (docs/design/add-essentials.md E 9, artboard 90):
// on the left the search (focused on open; `/` returns to it), the scope switch and the checklist as
// a listbox with group headings (arrow keys move, Home and End jump); on the right the selected line
// with a 96 px tile, "Need 1 · have 0" and its actions with their keys: Add this (Enter), Scan its
// barcode (B), Link an item I have (L), Something not on the list. Single keys pause in text fields
// and follow the Keyboard shortcuts switch (desktop-web.md §6).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { pickerSections, searchLines, type LinkCandidate } from '../../../domain/essentialsPicker';
import { formatNumber } from '../../../i18n/format';
import { scanPath } from '../../../routes';
import { essentialIcon } from '../../components/essentialIcon';
import { Icon } from '../../components/Icon';
import { UndoToast } from '../../components/UndoToast';
import { useCategories } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { isTypingTarget } from '../../shortcuts/guard';
import { shortcutsEnabled } from '../../desktop/prefs';
import { locationName } from '../item/format';
import { linkProduct } from './linking';
import { LinkSheet } from './LinkSheet';
import { hasCandidates, usePickerModel, type LineRow } from './model';
import './essentials.css';
import './essentialsDesk.css';

export interface EssentialsDeskProps {
  bagId: string | null;
  /** Swaps the dialog to the add flow or the scan step (`?add=…`). */
  onNavigate(path: string): void;
  onScope(bagId: string | null): void;
  onNoLines(): void;
}

type Option = { kind: 'heading'; id: string; label: string } | { kind: 'line'; row: LineRow };

export function EssentialsDesk(props: EssentialsDeskProps) {
  const { t, i18n } = useTranslation('essentials');
  const { t: tp } = useTranslation('presets');
  const { t: tc } = useTranslation('common');
  const tpAny = tp as unknown as (k: string) => string;
  const model = usePickerModel(props.bagId);
  const categories = useCategories();
  const repositories = useRepositories();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [linking, setLinking] = useState<LineRow | null>(null);
  const [toast, setToast] = useState<{ id: number; productId: string; message: string } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const searchId = useId();

  useEffect(() => {
    // IonModal moves focus into the dialog after it opens; the field takes it back.
    const timer = setTimeout(() => search.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, []);

  const hasLinkedLine = model ? model.view.statuses.some((s) => s.item.rule.kind === 'linkedProducts') : true;
  const { onNoLines } = props;
  useEffect(() => {
    if (model && !hasLinkedLine) onNoLines();
  }, [model, hasLinkedLine, onNoLines]);

  const options: Option[] = useMemo(() => {
    if (!model) return [];
    const searching = query.trim() !== '';
    if (searching) {
      return searchLines(model.view.statuses, query, (item) => tpAny(item.labelKey), i18n.language).flatMap((s) => {
        const row = model.byId.get(s.item.id);
        return row ? [{ kind: 'line' as const, row }] : [];
      });
    }
    const sections = pickerSections(model.view.statuses);
    const out: Option[] = [];
    for (const g of sections.groups) {
      out.push({ kind: 'heading', id: g.group, label: tpAny(`groups.${g.group}`) });
      for (const s of g.lines) {
        const row = model.byId.get(s.item.id);
        if (row) out.push({ kind: 'line', row });
      }
    }
    if (sections.have.length > 0) {
      out.push({ kind: 'heading', id: 'have', label: t(model.view.bag ? 'group.packed' : 'group.have') });
      for (const s of sections.have) {
        const row = model.byId.get(s.item.id);
        if (row) out.push({ kind: 'line', row });
      }
    }
    return out;
  }, [model, query, i18n.language, t, tpAny]);
  const lines = options.flatMap((o) => (o.kind === 'line' ? [o.row] : []));
  const current = lines.find((r) => r.item.id === selected) ?? lines[0] ?? null;

  useEffect(() => {
    if (current) list.current?.querySelector(`[data-line="${current.item.id}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const add = useCallback((row: LineRow | null) => row && props.onNavigate(row.path), [props]);
  const scan = useCallback(
    (row: LineRow | null) =>
      props.onNavigate(scanPath('ios', row && !row.target ? { essential: row.item.id, location: props.bagId } : { location: props.bagId })),
    [props],
  );
  const link = async (row: LineRow, candidate: LinkCandidate) => {
    setLinking(null);
    try {
      await linkProduct(repositories.products, candidate.product.id, row.item.id);
      setToast({ id: Date.now(), productId: candidate.product.id, message: t('link.toast', { name: candidate.product.name, label: row.label }) });
    } catch {
      /* nothing was written */
    }
  };

  const move = (to: number) => {
    const row = lines[Math.max(0, Math.min(lines.length - 1, to))];
    if (row) setSelected(row.item.id);
  };
  const index = current ? lines.indexOf(current) : -1;
  const onKeyDown = (e: KeyboardEvent) => {
    if (linking || e.ctrlKey || e.altKey || e.metaKey) return;
    const typing = isTypingTarget(e.target);
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(index + 1);
        return;
      case 'ArrowUp':
        e.preventDefault();
        move(index - 1);
        return;
      case 'Home':
      case 'End':
        if (typing) return;
        e.preventDefault();
        move(e.key === 'Home' ? 0 : lines.length - 1);
        return;
      case 'Enter':
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        e.preventDefault();
        add(current);
        return;
    }
    if (typing || !shortcutsEnabled()) return;
    const key = e.key.toLowerCase();
    if (key === '/') {
      e.preventDefault();
      search.current?.focus();
    } else if (key === 'b' && current && !current.target) {
      e.preventDefault();
      scan(current);
    } else if (key === 'l' && current && !current.target && hasCandidates(current)) {
      e.preventDefault();
      setLinking(current);
    }
  };

  if (!model) return <div className="mp-es-desk" data-testid="essentials-loading" />;
  const { view } = model;
  const bag = view.bag;
  const preset = view.preset;
  const foot = [
    bag
      ? t('bag.count', { met: formatNumber(view.met), total: formatNumber(view.total) })
      : t('count', { met: formatNumber(view.met), total: formatNumber(view.total) }),
    ...(preset.source ? [tpAny(bag ? `${preset.id}.kitBasedOn` : `${preset.id}.basedOn`), ...(preset.disclaimerKey ? [tpAny(preset.disclaimerKey)] : [])] : []),
  ].join(' ');

  return (
    <div className="mp-es-desk" onKeyDown={onKeyDown} data-testid="essentials" data-scope={bag ? 'bag' : 'home'}>
      <div className="mp-es-desk__grid">
        <section className="mp-es-desk__left" aria-label={t('desktop.list')}>
          <div className="mp-es-desk__tools">
            <label className="mp-es-search mp-es-desk__search" htmlFor={searchId}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={search}
                id={searchId}
                type="search"
                value={query}
                placeholder={t(bag ? 'search.bagLabel' : 'search.label')}
                aria-label={t(bag ? 'search.bagLabel' : 'search.label')}
                aria-controls={listId}
                autoComplete="off"
                data-testid="essentials-search"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(null);
                }}
              />
              <kbd className="mp-key" aria-hidden="true">
                /
              </kbd>
            </label>
            {view.kitBags.length > 0 && (
              <div className="mp-es-desk__seg" role="group" aria-label={t('scope.a11y')} data-testid="essentials-scope">
                <button type="button" aria-pressed={bag === null} className={bag === null ? 'on' : undefined} onClick={() => props.onScope(null)}>
                  {t('scope.home')}
                </button>
                {view.kitBags.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={bag?.id === b.id}
                    className={bag?.id === b.id ? 'on' : undefined}
                    onClick={() => props.onScope(b.id)}
                  >
                    {locationName(b)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {query.trim() !== '' && (
            <p className="mp-es-d" role="status" data-testid="es-matches">
              {lines.length > 0 ? t('search.matches', { count: lines.length }) : t('search.none', { text: query.trim() })}
            </p>
          )}
          <div
            ref={list}
            id={listId}
            className="mp-es-desk__list"
            role="listbox"
            tabIndex={0}
            aria-label={t('desktop.list')}
            aria-activedescendant={current ? `${listId}-${current.item.id}` : undefined}
            data-testid="es-listbox"
          >
            {options.map((o) =>
              o.kind === 'heading' ? (
                <div key={`h-${o.id}`} className="mp-es-desk__sec" role="presentation">
                  {o.label}
                </div>
              ) : (
                <div
                  key={o.row.item.id}
                  id={`${listId}-${o.row.item.id}`}
                  role="option"
                  aria-selected={current?.item.id === o.row.item.id}
                  className={`mp-es-desk__opt${current?.item.id === o.row.item.id ? ' mp-es-desk__opt--sel' : ''}`}
                  data-line={o.row.item.id}
                  data-state={o.row.state}
                  data-testid={`es-option-${o.row.item.id}`}
                  onClick={() => setSelected(o.row.item.id)}
                  onDoubleClick={() => add(o.row)}
                >
                  <span className={o.row.state === 'missing' ? 'mp-es-ic mp-es-ic--missing mp-es-ic--small' : 'mp-es-ic mp-es-ic--tint mp-es-ic--small'} aria-hidden="true">
                    <Icon name={essentialIcon(o.row.item)} size={18} />
                  </span>
                  <span className="mp-es-desk__name">{o.row.label}</span>
                  <span className="mp-es-desk__state mp-es-num">{o.row.state === 'done' ? t(bag ? 'state.packed' : 'state.done') : o.row.text}</span>
                </div>
              ),
            )}
          </div>
          <p className="mp-es-d">
            {t('desktop.keys')} <kbd className="mp-key">↑</kbd> <kbd className="mp-key">↓</kbd>
          </p>
        </section>
        {current && (
          <aside className="mp-es-desk__right" aria-label={current.label} data-testid="es-selected">
            <div className="mp-es-desk__head">
              {current.item.illustrationId ? (
                <ImageSlot id={current.item.illustrationId} size="tileL" decorative photo />
              ) : (
                <span className="mp-es-desk__tile" aria-hidden="true">
                  <Icon name={essentialIcon(current.item)} size={44} />
                </span>
              )}
              <div className="mp-es-g">
                <h3 className="mp-es-desk__title">{current.label}</h3>
                <span className="mp-es-d mp-es-num">
                  {current.target ? current.text : t('desktop.need', { needed: formatNumber(current.status.needed), have: formatNumber(current.status.have) })}
                </span>
              </div>
            </div>
            <button type="button" className="mp-desk-btn mp-desk-btn--primary mp-es-desk__go" onClick={() => add(current)} data-testid="es-add-this">
              {current.target ? t('search.scan') : t('desktop.add')}
              <kbd className="mp-key" aria-hidden="true">
                Enter
              </kbd>
            </button>
            {!current.target && (
              <button type="button" className="mp-desk-btn" onClick={() => scan(current)} data-testid="es-scan-this">
                {t('more.scan')}
                <kbd className="mp-key" aria-hidden="true">
                  B
                </kbd>
              </button>
            )}
            {!current.target && hasCandidates(current) && (
              <button type="button" className="mp-desk-btn" onClick={() => setLinking(current)} data-testid="es-link-this">
                {t('more.link')}
                <kbd className="mp-key" aria-hidden="true">
                  L
                </kbd>
              </button>
            )}
            <span className="mp-es-desk__spacer" />
            <button type="button" className="mp-desk-btn mp-desk-btn--text mp-es-desk__else" onClick={() => scan(null)} data-testid="es-else">
              {t('else.title')}
            </button>
          </aside>
        )}
      </div>
      <p className="mp-es-desk__foot mp-es-num" data-testid="es-foot">
        {foot}
      </p>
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
            add(linking);
          }}
          onClose={() => setLinking(null)}
        />
      )}
      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={tc('actions.undo')}
          onAction={() => {
            const id = toast.productId;
            setToast(null);
            void linkProduct(repositories.products, id, null).catch(() => undefined);
          }}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}
