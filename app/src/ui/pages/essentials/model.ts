// SPDX-License-Identifier: GPL-3.0-only
// What the essentials picker shows for each line (docs/design/add-essentials.md E 5.1, E 5.4, E 5.7,
// E 8): the state text, the per-person segments, what is linked, stock in a bag that does not count
// at home, the link candidates and the one name suggestion. Built from the live rows in render.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isLinkedLine,
  lineState,
  linkCandidates,
  nameSuggestion,
  type LineState,
  type LinkCandidate,
  type LinkCandidates,
} from '../../../domain/essentialsPicker';
import type {
  EssentialItem,
  EssentialStatus,
  LiveBag,
  Location,
  Product,
  Readiness,
} from '../../../domain/types';
import {
  formatDays,
  formatKcal,
  formatNumber,
  formatQuantity,
  formatVolume,
} from '../../../i18n/format';
import enPresets from '../../../i18n/locales/en/presets.json';
import { addKindPath, scanPath } from '../../../routes';
import { useInventory } from '../../hooks/useInventory';
import { useShoppingSummary } from '../../hooks/useShopping';
import { useEssentialsScope, type EssentialsScopeView } from '../../hooks/useEssentialsScope';
import { useReadiness } from '../../hooks/useReadiness';
import { getAppMode } from '../../theme/mode';
import { locationName } from '../item/format';

/** The per-person segments are drawn up to this many (E 5.1). */
export const MAX_SEGMENTS = 6;

export interface LineRow {
  status: EssentialStatus;
  item: EssentialItem;
  label: string;
  state: LineState;
  /** Water or food: opens Scan, no "more" button. */
  target: boolean;
  text: string;
  /** Filled and total segments of a per-person line, `null` when not drawn. */
  segments: { filled: number; total: number } | null;
  /** E 8: home line missing, stock packed in a bag that does not count at home. */
  elsewhere: string | null;
  /** Live products linked to the line. */
  linked: Product[];
  candidates: LinkCandidates;
  suggestion: { candidate: LinkCandidate; location: string } | null;
  /** Where tapping the line goes (the add flow, or Scan for a target line). */
  path: string;
}

export interface PickerModel {
  view: EssentialsScopeView;
  /** docs/design/shopping-list.md SL 4 entry 4: missing lines that are on the shopping list. */
  onList: number;
  rows: LineRow[];
  byId: Map<string, LineRow>;
  locations: readonly Location[];
  readiness: Readiness;
}

const deepGet = (bundle: unknown, key: string): string | null => {
  const v = key
    .split('.')
    .reduce<unknown>(
      (n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined),
      bundle,
    );
  return typeof v === 'string' ? v : null;
};

/** The label of a line in English, for the name match (E 6 rule 3). */
export const englishLabel = (item: EssentialItem): string | null =>
  deepGet(enPresets, item.labelKey);

export function usePickerModel(bagId: string | null): PickerModel | undefined {
  const { t, i18n } = useTranslation('essentials');
  const { t: tp } = useTranslation('presets');
  const inventory = useInventory();
  const readiness = useReadiness();
  const view = useEssentialsScope(bagId);
  const shopping = useShoppingSummary();
  const language = i18n.language;
  return useMemo(() => {
    if (!inventory || !readiness || !view) return undefined;
    let onList = 0;
    const mode = getAppMode();
    const bag: LiveBag | null = view.bag;
    const locById = new Map(inventory.locations.map((l) => [l.id, l]));
    const live = inventory.batches.filter((b) => b.deletedAt === null && b.quantity > 0);
    const label = (item: EssentialItem) => (tp as unknown as (k: string) => string)(item.labelKey);
    const settings = inventory.settings;
    const rows = view.statuses.map((status): LineRow => {
      const item = status.item;
      const state = lineState(status);
      const target = !isLinkedLine(item);
      const each = item.perPerson > 0;
      let text: string;
      let segments: LineRow['segments'] = null;
      const linked = inventory.products.filter(
        (p) => p.deletedAt === null && p.essentialId === item.id,
      );
      if (target) {
        const cover = item.rule.kind === 'waterTarget' ? readiness.water : readiness.food;
        text = cover.met
          ? t(bag ? 'state.packed' : 'state.done')
          : t('state.days', {
              have: formatDays(cover.days ?? 0),
              target: formatNumber(settings.targetDays),
              short:
                item.rule.kind === 'waterTarget'
                  ? formatVolume(cover.short)
                  : formatKcal(cover.short),
            });
      } else if (state === 'done') {
        // "Lanterna · 1 torch · Go-bag": the first linked product with stock in the scope.
        const inScope = live.filter(
          (b) => linked.some((p) => p.id === b.productId) && (bag ? b.locationId === bag.id : true),
        );
        const first = inScope[0];
        const product = first ? linked.find((p) => p.id === first.productId) : undefined;
        if (first && product) {
          const quantity = inScope
            .filter((b) => b.productId === product.id)
            .reduce((n, b) => n + b.quantity, 0);
          const loc = locById.get(first.locationId);
          text = t('state.linked', {
            name: product.name,
            quantity: formatQuantity(quantity, product.unit, product.unitLabel),
            location: loc ? locationName(loc) : '',
          });
        } else text = t(bag ? 'state.packed' : 'state.done');
      } else if (state === 'missing') {
        const listed = shopping?.essentialIds.has(item.id) ?? false;
        if (listed) onList += 1;
        text = listed ? t('state.onList') : t(each ? 'state.missingEach' : 'state.missing');
      } else {
        text = t(each ? 'state.partialEach' : 'state.partial', {
          have: formatNumber(status.have),
          needed: formatNumber(status.needed),
        });
      }
      if (!target && state === 'partial' && status.needed <= MAX_SEGMENTS) {
        segments = { filled: Math.min(status.have, status.needed), total: status.needed };
      }
      // E 8: an item packed in a bag that does not count at home leaves the home line missing.
      let elsewhere: string | null = null;
      if (!bag && !target && !status.met) {
        const away = live.filter((b) => {
          const loc = locById.get(b.locationId);
          return (
            loc?.isBag && loc.countsTowardHome === false && linked.some((p) => p.id === b.productId)
          );
        });
        const firstAway = away[0];
        const awayBag = firstAway ? locById.get(firstAway.locationId) : undefined;
        const product = firstAway ? linked.find((p) => p.id === firstAway.productId) : undefined;
        if (awayBag && product) {
          const n = away
            .filter((b) => b.locationId === awayBag.id)
            .reduce((s, b) => s + b.quantity, 0);
          elsewhere = t('state.elsewhere', {
            quantity: formatQuantity(n, product.unit, product.unitLabel),
            bag: locationName(awayBag),
          });
        }
      }
      const labels = [label(item), englishLabel(item) ?? ''];
      const candidates = target
        ? { inCategory: [], other: [] }
        : linkCandidates(
            item,
            inventory.products,
            inventory.batches,
            bag ? { kind: 'bag', bagId: bag.id } : { kind: 'home', locations: inventory.locations },
            labels,
            language,
          );
      const match = state === 'missing' && !target ? nameSuggestion(candidates) : null;
      const matchLoc = match ? locById.get(match.locationId) : undefined;
      const location = bag?.id ?? null;
      return {
        status,
        item,
        label: label(item),
        state,
        target,
        text,
        segments,
        elsewhere,
        linked,
        candidates,
        suggestion: match
          ? { candidate: match, location: matchLoc ? locationName(matchLoc) : '' }
          : null,
        path: target
          ? scanPath(mode, { location })
          : addKindPath('item', { essential: item.id, location }),
      };
    });
    return {
      view,
      onList,
      rows,
      byId: new Map(rows.map((r) => [r.item.id, r])),
      locations: inventory.locations,
      readiness,
    };
  }, [inventory, readiness, view, t, tp, language, shopping]);
}

/** Whether the line has anything to link (E 6 rule 7). */
export const hasCandidates = (row: Pick<LineRow, 'candidates'>): boolean =>
  row.candidates.inCategory.length + row.candidates.other.length > 0;
