/* Arranges the elements of a timeline in its rows, and finds what is wrong with it. */
import { nonEmpty, nth, present } from '../../../../../core/platform/present';
import type { TimelineDocument, TimelineElement } from '../document';
import { type ReadonlyDoc, beginOf, connectionKey, elementKey, finishOf, placeOfId, shownLabel } from './operations';
import { DAY, dateText, hasClock, readTime, today } from './times';

/* ---- arranging the rows ------------------------------------------------------------------------------------------ */

/* how wide the first fit draws a timeline's span, the least space between two elements of a row, and a moment's parts */
const FIT = 1000;
const CLEAR = 12;
const MOMENT = { radius: 9, gap: 6, letter: 6.6 };

interface RowItem {
  id: string;
  from: number;
  to: number;
}
/* Puts items on as few rows as their extents allow, related ones near each other, and two that are kept apart on two
   rows, then swaps neighbouring rows while that shortens the relations, as the row packing of every host does. */
function packed(
  items: readonly RowItem[],
  links: ReadonlyArray<readonly [string, string]>,
  apart: ReadonlyArray<readonly [string, string]>,
): Map<string, number> {
  const ordered = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.from - b.item.from || a.item.to - b.item.to || a.index - b.index)
    .map(entry => entry.item);
  const linked = new Map<string, string[]>(ordered.map(item => [item.id, []]));
  for (const [from, to] of links) {
    if (from !== to && linked.has(from) && linked.has(to)) {
      present(linked.get(from), 'linked.get(from)').push(to);
      present(linked.get(to), 'linked.get(to)').push(from);
    }
  }
  const avoided = new Map<string, string[]>(ordered.map(item => [item.id, []]));
  for (const [one, other] of apart) {
    if (one !== other && avoided.has(one) && avoided.has(other)) {
      present(avoided.get(one), 'avoided.get(one)').push(other);
      present(avoided.get(other), 'avoided.get(other)').push(one);
    }
  }
  const freeFrom: number[] = [];
  const rows = new Map<string, number>();
  for (const item of ordered) {
    const shunned = new Set(
      present(avoided.get(item.id), 'avoided .get(item.id)')
        .filter(id => rows.has(id))
        .map(id => present(rows.get(id), 'rows.get(id)')),
    );
    const fits = (row: number): boolean =>
      !((row < freeFrom.length && nth(freeFrom, row) > item.from) || shunned.has(row));
    const placed = present(linked.get(item.id), 'linked .get(item.id)')
      .filter(id => rows.has(id))
      .map(id => present(rows.get(id), 'rows.get(id)'));
    const free: number[] = [];
    for (let row = 0; row < freeFrom.length; row++) {
      if (fits(row)) {
        free.push(row);
      }
    }
    let row = 0;
    if (!free.length) {
      while (!fits(row)) {
        row++;
      }
    } else if (!placed.length) {
      row = nth(free, 0);
    } else {
      const wanted = placed.reduce((sum, value) => sum + value, 0) / placed.length;
      row = nth(
        [...free].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b),
        0,
      );
    }
    while (freeFrom.length <= row) {
      freeFrom.push(-Infinity);
    }
    freeFrom[row] = item.to + CLEAR;
    rows.set(item.id, row);
  }
  const at = freeFrom.map((_, index) => index);
  const pairs: Array<[string, string]> = [];
  for (const item of ordered) {
    for (const other of present(linked.get(item.id), 'linked.get(item.id)')) {
      if (item.id < other) {
        pairs.push([item.id, other]);
      }
    }
  }
  const length = (): number =>
    pairs.reduce(
      (sum, [from, to]) =>
        sum +
        Math.abs(nth(at, present(rows.get(from), 'rows.get(from)')) - nth(at, present(rows.get(to), 'rows.get(to)'))),
      0,
    );
  let best = length();
  for (let pass = 0; pass < 64; pass++) {
    let kept = false;
    for (let position = 0; position + 1 < at.length; position++) {
      const upper = at.indexOf(position);
      const lower = at.indexOf(position + 1);
      [at[upper], at[lower]] = [nth(at, lower), nth(at, upper)];
      const swapped = length();
      if (swapped < best - 1e-9) {
        best = swapped;
        kept = true;
      } else {
        [at[upper], at[lower]] = [nth(at, lower), nth(at, upper)];
      }
    }
    if (!kept) {
      break;
    }
  }
  return new Map([...rows].map(([id, row]) => [id, nth(at, row)]));
}

/* why a timeline cannot be arranged */
export const NOTHING_TO_ARRANGE = 'There is nothing to arrange until this timeline has an element.';

/* Puts every element on the row that keeps the timeline least cluttered; no time changes. An element without an id,
   without a begin that reads, or with the id of an earlier one keeps its row. Answers how many rows changed. */
export function arrange(doc: TimelineDocument): number {
  const taken = new Set<string>();
  const elements = doc.elements.filter(
    element => !!element.id && beginOf(element) !== undefined && !taken.has(element.id) && !!taken.add(element.id),
  );
  if (!elements.length) {
    return 0;
  }
  const first = Math.min(...elements.map(element => present(beginOf(element), 'beginOf(element)')));
  const span = Math.max(
    Math.max(...elements.map(element => present(finishOf(element), 'finishOf(element)'))) - first,
    DAY,
  );
  const per = FIT / span;
  const byId = new Map(elements.map(element => [present(element.id, 'element.id'), element]));
  const isMoment = (id: string): boolean => byId.has(id) && present(byId.get(id), 'byId.get(id)').end === undefined;
  const later = (id: string, than: string): boolean =>
    byId.has(id) &&
    present(beginOf(present(byId.get(id), 'byId.get(id)')), "beginOf(present(byId.get(id), 'byId.get(id)'))") >
      present(beginOf(present(byId.get(than), 'byId.get(than)')), "beginOf(present(byId.get(than), 'byId.get(than)'))");
  const links = (doc.connections ?? []).map(one => [one.from, one.to] as const);
  const apart = links.filter(([from, to]) => (isMoment(from) && later(to, from)) || (isMoment(to) && later(from, to)));
  const items = elements.map((element): RowItem => {
    const left = (present(beginOf(element), 'beginOf(element)') - first) * per;
    if (element.end !== undefined) {
      return {
        id: present(element.id, 'element.id'),
        from: left,
        to: Math.max(left + 2, (present(finishOf(element), 'finishOf(element)') - first) * per),
      };
    }
    return {
      id: present(element.id, 'element.id'),
      from: left - MOMENT.radius,
      to: left + MOMENT.radius + MOMENT.gap + shownLabel(element).length * MOMENT.letter,
    };
  });
  const rows = packed(items, links, apart);
  let changed = 0;
  for (const element of elements) {
    const row = rows.get(present(element.id, 'element.id'));
    if (row !== undefined && row !== element.row) {
      element.row = row;
      changed++;
    }
  }
  return changed;
}

/* ---- what is wrong ----------------------------------------------------------------------------------------------- */

export interface Finding {
  severity: 'warning' | 'error';
  message: string;
  /* the name on the canvas of what it is about */
  element: string;
}
const named = (element: Readonly<TimelineElement>): string =>
  `'${nonEmpty(element.label) ?? nonEmpty(element.id) ?? ''}'`;

/* What is wrong with a timeline, in the order every host says it: the ids, then the times of each element, then the
   ends of each connection. Every one is a warning: the rest of the timeline still draws. */
export function findingsOf(doc: ReadonlyDoc): Finding[] {
  const found: Finding[] = [];
  const seen = new Set<string>();
  const connections = doc.connections ?? [];
  doc.elements.forEach((element, at) => {
    if (!element.id) {
      found.push({
        severity: 'warning',
        message: `${named(element)} has no id, so nothing can connect to it.`,
        element: elementKey(at),
      });
    } else if (seen.has(element.id)) {
      found.push({
        severity: 'warning',
        message: `The id '${element.id}' is declared more than once, which makes every reference to it ambiguous.`,
        element: elementKey(at),
      });
    }
    if (element.id) {
      seen.add(element.id);
    }
  });
  connections.forEach((one, at) => {
    if (one.id && seen.has(one.id)) {
      found.push({
        severity: 'warning',
        message: `The id '${one.id}' is declared more than once, which makes every reference to it ambiguous.`,
        element: connectionKey(at),
      });
    }
    if (one.id) {
      seen.add(one.id);
    }
  });
  doc.elements.forEach((element, at) => {
    const key = elementKey(at);
    const begin = readTime(element.begin);
    const end = element.end === undefined ? undefined : readTime(element.end);
    if (begin === undefined) {
      found.push({
        severity: 'warning',
        message: `${named(element)} begins at '${element.begin}', which is not a time this timeline can read.`,
        element: key,
      });
    }
    if (element.end !== undefined && end === undefined) {
      found.push({
        severity: 'warning',
        message: `${named(element)} ends at '${element.end}', which is not a time this timeline can read.`,
        element: key,
      });
    }
    if (begin !== undefined && end !== undefined && end < begin) {
      found.push({ severity: 'warning', message: `${named(element)} ends before it begins.`, element: key });
    }
    if (element.end !== undefined && hasClock(element.begin) !== hasClock(element.end)) {
      found.push({
        severity: 'warning',
        message: `${named(element)} mixes a date and a date with a time of day; begin and end must both be dates, or both carry a time.`,
        element: key,
      });
    }
  });
  connections.forEach((one, at) => {
    for (const end of [one.from, one.to]) {
      if (end && placeOfId(doc, end) < 0) {
        found.push({
          severity: 'warning',
          message: `A connection names '${end}', and no element with that id is on this timeline.`,
          element: connectionKey(at),
        });
      }
    }
  });
  return found;
}

/* the time a dropped element begins at where nothing says another: today */
export const todayText = (): string => dateText(today());
