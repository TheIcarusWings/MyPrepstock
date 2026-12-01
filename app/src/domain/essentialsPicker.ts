// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock: the essentials picker (docs/design/add-essentials.md E 5, E 6, E 7.3, E 7.4). Pure:
// the line states, the groups and their order, search, the products that can be linked to a line,
// the next line on the list and the quantity a line starts with. The statuses come from
// `essentialsStatus` (At home) or `bagKitStatus` (a bag); nothing here counts stock itself.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { batchesInBag, homeCountedBatches } from './bag';
import type {
  Batch,
  EssentialGroup,
  EssentialItem,
  EssentialStatus,
  Id,
  Location,
  Product,
} from './types';

/** E 5.3: the order of the groups; `supplies` (water and food) is last. */
export const GROUP_ORDER: readonly EssentialGroup[] = [
  'firstAid',
  'lightPower',
  'documents',
  'personal',
  'safety',
  'supplies',
];

export type LineState = 'missing' | 'partial' | 'done';

/** E 5.1: done when met, missing with nothing counted, partial in between. */
export function lineState(status: Pick<EssentialStatus, 'have' | 'needed' | 'met'>): LineState {
  if (status.met) return 'done';
  return status.have > 0 ? 'partial' : 'missing';
}

/** A line the add flow can fill (target lines are filled by stocking up and open Scan). */
export const isLinkedLine = (item: Pick<EssentialItem, 'rule'>): boolean =>
  item.rule.kind === 'linkedProducts';

export interface PickerGroup {
  group: EssentialGroup;
  lines: EssentialStatus[];
}

export interface PickerSections {
  /** The lines still to add, by group (E 5.3 rules 1 to 3, 5). Groups with no such line are left out. */
  groups: PickerGroup[];
  /** "Have already" (bag: "Packed"): every met line, in the preset's order (rule 4). */
  have: EssentialStatus[];
}

const groupIndex = (item: EssentialItem): number => {
  const i = GROUP_ORDER.indexOf(item.group);
  return i < 0 ? GROUP_ORDER.length : i;
};

/** E 5.3, `pickerSections(statuses)`. */
export function pickerSections(statuses: readonly EssentialStatus[]): PickerSections {
  const order = new Map(statuses.map((s, i) => [s.item.id, i]));
  const unmet = statuses.filter((s) => !s.met);
  const groups: PickerGroup[] = [];
  for (const group of GROUP_ORDER) {
    const lines = unmet
      .filter((s) => s.item.group === group)
      .sort((a, b) => {
        const ra = lineState(a) === 'missing' ? 0 : 1;
        const rb = lineState(b) === 'missing' ? 0 : 1;
        return ra - rb || (order.get(a.item.id) ?? 0) - (order.get(b.item.id) ?? 0);
      });
    if (lines.length > 0) groups.push({ group, lines });
  }
  // A group the preset uses but GROUP_ORDER does not know still shows, last.
  const strays = unmet.filter((s) => !GROUP_ORDER.includes(s.item.group));
  if (strays.length > 0) groups.push({ group: strays[0]!.item.group, lines: strays });
  return { groups, have: statuses.filter((s) => s.met) };
}

/** The unmet lines in the order the picker shows them. */
export function pickerOrder(statuses: readonly EssentialStatus[]): EssentialStatus[] {
  return pickerSections(statuses).groups.flatMap((g) => g.lines);
}

/** "Still to add" (E 5.1): `total − met`, the Dashboard's number. */
export function stillToAdd(statuses: readonly EssentialStatus[]): number {
  return statuses.filter((s) => !s.met).length;
}

/**
 * E 4 table, "unknown id": the checklist line an add may be linked to, or `null`. Only a line of
 * linked products of the given lists counts; a target line, a line of another country's list or
 * any other text from the address links nothing (a product holding such an id would count for no
 * line and could never be linked to one).
 */
export function linkableLine(
  essentialId: string | null | undefined,
  items: ReadonlyArray<Pick<EssentialItem, 'id' | 'rule'>>,
): string | null {
  if (!essentialId) return null;
  return items.some((item) => item.id === essentialId && isLinkedLine(item)) ? essentialId : null;
}

/* ------------------------------------------------------------------ search (E 5.6) */

/** Case and accents ignored: NFD, combining marks stripped, lower case in the app language. */
export function normaliseText(text: string, language?: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase(language).trim();
}

/** Lines whose label contains `query`: unmet first, then done, each in the preset's order. */
export function searchLines(
  statuses: readonly EssentialStatus[],
  query: string,
  label: (item: EssentialItem) => string,
  language?: string,
): EssentialStatus[] {
  const q = normaliseText(query, language);
  if (q === '') return [];
  const hits = statuses.filter((s) => normaliseText(label(s.item), language).includes(q));
  return [...hits.filter((s) => !s.met), ...hits.filter((s) => s.met)];
}

/* ------------------------------------------------------------------ linking (E 6) */

export type LinkScope =
  { kind: 'home'; locations: readonly Location[] } | { kind: 'bag'; bagId: Id };

export interface LinkCandidate {
  product: Product;
  /** Units in the scope. */
  quantity: number;
  /** Where most of it is in the scope. */
  locationId: Id;
  /** The name contains the line's label (E 6 rule 3). */
  nameMatch: boolean;
}

export interface LinkCandidates {
  /** Products in the line's category (shown first). */
  inCategory: LinkCandidate[];
  /** Every other candidate ("Show items in other categories"). */
  other: LinkCandidate[];
}

/**
 * E 6 rules 1 to 3: live, unlinked products with a live batch in the scope (At home: a home-counted
 * batch; a bag: a batch in it), water containers left out. Name matches first, then by name.
 * `labels` are the line's label in the app language and in English.
 */
export function linkCandidates(
  item: Pick<EssentialItem, 'categoryId'>,
  products: readonly Product[],
  batches: readonly Batch[],
  scope: LinkScope,
  labels: readonly string[],
  language?: string,
): LinkCandidates {
  const live = batches.filter((b) => b.deletedAt === null && b.quantity > 0);
  const scoped =
    scope.kind === 'bag'
      ? batchesInBag(live, scope.bagId)
      : homeCountedBatches(live, scope.locations);
  const wanted = labels.map((l) => normaliseText(l, language)).filter((l) => l !== '');
  const all: Array<LinkCandidate & { inCategory: boolean }> = [];
  for (const product of products) {
    if (
      product.deletedAt !== null ||
      product.essentialId !== null ||
      product.kind === 'waterContainer'
    )
      continue;
    const mine = scoped.filter((b) => b.productId === product.id);
    if (mine.length === 0) continue;
    const byPlace = new Map<Id, number>();
    for (const b of mine) byPlace.set(b.locationId, (byPlace.get(b.locationId) ?? 0) + b.quantity);
    const [locationId] = [...byPlace.entries()].sort((a, b) => b[1] - a[1])[0] as [Id, number];
    const name = normaliseText(product.name, language);
    all.push({
      product,
      quantity: mine.reduce((n, b) => n + b.quantity, 0),
      locationId,
      nameMatch: wanted.some((w) => name.includes(w)),
      inCategory: product.categoryId === item.categoryId,
    });
  }
  const collator = new Intl.Collator(language, { sensitivity: 'base', numeric: true });
  all.sort(
    (a, b) =>
      Number(b.nameMatch) - Number(a.nameMatch) || collator.compare(a.product.name, b.product.name),
  );
  const strip = ({
    inCategory: _ignored,
    ...c
  }: LinkCandidate & { inCategory: boolean }): LinkCandidate => c;
  return {
    inCategory: all.filter((c) => c.inCategory).map(strip),
    other: all.filter((c) => !c.inCategory).map(strip),
  };
}

/** E 5.7: the one candidate that matches by name, or null when there are none or several. */
export function nameSuggestion(candidates: LinkCandidates): LinkCandidate | null {
  const matches = [...candidates.inCategory, ...candidates.other].filter((c) => c.nameMatch);
  return matches.length === 1 ? (matches[0] as LinkCandidate) : null;
}

/* ------------------------------------------------------------------ the add flow (E 7.3, E 7.4) */

/**
 * "Next on the list": the first unmet `linkedProducts` line after `currentId` in picker order,
 * wrapping round; never the current line, never a target line. `null` when none is left.
 */
export function nextLine(
  statuses: readonly EssentialStatus[],
  currentId: string,
): EssentialStatus | null {
  const index = new Map(statuses.map((s, i) => [s.item.id, i]));
  const candidates = pickerOrder(statuses).filter(
    (s) => isLinkedLine(s.item) && s.item.id !== currentId,
  );
  if (candidates.length === 0) return null;
  const current = statuses.find((s) => s.item.id === currentId);
  if (!current) return candidates[0] as EssentialStatus;
  const key = (s: EssentialStatus): [number, number] => [
    groupIndex(s.item),
    index.get(s.item.id) ?? 0,
  ];
  const [cg, ci] = key(current);
  const after = candidates.find((s) => {
    const [g, i] = key(s);
    return g > cg || (g === cg && i > ci);
  });
  return after ?? (candidates[0] as EssentialStatus);
}

/** E 7.3: what is still needed, at least 1. */
export function startQuantity(status: Pick<EssentialStatus, 'needed' | 'have'>): number {
  return Math.max(1, status.needed - status.have);
}
