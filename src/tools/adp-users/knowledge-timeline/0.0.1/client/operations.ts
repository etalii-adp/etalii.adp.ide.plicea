/* What is done to a timeline, the same from its canvas, its Properties, the agent and a collaboration: adding an element
   or a moment, relating two, adding one after or below another, giving a moment an end or taking a period's away,
   moving and resizing, taking elements away with what connects them, arranging the rows, and what is wrong with it.
   An element is named on the canvas by e.<its place> and a connection by c.<its place>; in the file both by their
   ids. Nothing here draws. */
import type { TimelineConnection, TimelineDocument, TimelineElement } from '../document';
import { DAY, dateText, dayOf, hasClock, readTime, textLike, today } from './times';
import { newShortGuid } from '../../../../../core/platform/ids';
import { present } from '../../../../../core/platform/present';

interface ReadonlyDoc {
  readonly elements: ReadonlyArray<Readonly<TimelineElement>>;
  readonly connections?: ReadonlyArray<Readonly<TimelineConnection>>;
}

/* how long an element that is added lasts, and how far after another one an element added after it begins */
export const LASTS = 14;
export const AFTER = 6;

/* ---- ids and names on the canvas -------------------------------------------------------------------------------- */

const ID = /^[A-Za-z0-9_-]{1,64}$/;
/* a new id: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newId = newShortGuid;
export const isId = (id: unknown): id is string => typeof id === 'string' && ID.test(id);

export const elementKey = (at: number): string => `e.${at}`;
export const connectionKey = (at: number): string => `c.${at}`;
/* the element or connection a name on the canvas stands for */
export function keyed(key: string): { what: 'e' | 'c'; at: number } | undefined {
  const found = /^([ec])\.(\d+)$/.exec(key);
  return found ? { what: found[1] as 'e' | 'c', at: Number(found[2]) } : undefined;
}
export const elementAt = (doc: ReadonlyDoc, key: string): number => {
  const found = keyed(key);
  return found?.what === 'e' && doc.elements[found.at] ? found.at : -1;
};
export const connectionAt = (doc: ReadonlyDoc, key: string): number => {
  const found = keyed(key);
  return found?.what === 'c' && doc.connections?.[found.at] ? found.at : -1;
};
/* the place of the element of an id: the first that has it, as a timeline resolves a connection's end */
export const placeOfId = (doc: ReadonlyDoc, id: string | undefined): number =>
  id ? doc.elements.findIndex(element => element.id === id) : -1;
/* the id of what a name on the canvas stands for, and back */
export function idOfKey(doc: ReadonlyDoc, key: string): string | undefined {
  const found = keyed(key);
  if (!found) {
    return undefined;
  }
  return found.what === 'e' ? doc.elements[found.at]?.id : doc.connections?.[found.at]?.id;
}
/* The key of the element an id is of, an element or a connection, or nothing where there is none. */
export function keyOfId(doc: ReadonlyDoc, id: string): string | undefined {
  const element = placeOfId(doc, id);
  if (element >= 0) {
    return elementKey(element);
  }
  const connection = doc.connections?.findIndex(one => one.id === id) ?? -1;
  return connection >= 0 ? connectionKey(connection) : undefined;
}
/* what an element is called: its label, or its id where it has none */
export const shownLabel = (element: Readonly<TimelineElement>): string => element.label || element.id || 'Element';

/* every id the timeline holds, elements and connections alike */
const idsOf = (doc: ReadonlyDoc): Set<string> =>
  new Set([...doc.elements, ...(doc.connections ?? [])].flatMap(one => (one.id ? [one.id] : [])));
/* a new id that nothing of the timeline holds */
export function freshId(doc: ReadonlyDoc): string {
  const taken = idsOf(doc);
  let id = newId();
  while (taken.has(id)) {
    id = newId();
  }
  return id;
}
/* Gives an id to every element and connection that has none, or one an earlier one has, as a timeline is changed or
   shared. A connection that named an element by a place it has no more is left as it is. */
export function giveIds(doc: TimelineDocument): void {
  const seen = new Set<string>();
  for (const one of [...doc.elements, ...(doc.connections ?? [])]) {
    if (!isId(one.id) || seen.has(one.id)) {
      let id = newId();
      while (seen.has(id) || idsOf(doc).has(id)) {
        id = newId();
      }
      one.id = id;
    }
    seen.add(one.id);
  }
}
/* whether a timeline has an element or connection without an id, or two of one id */
export function needsIds(doc: ReadonlyDoc): boolean {
  const seen = new Set<string>();
  return [...doc.elements, ...(doc.connections ?? [])].some(one => {
    if (!isId(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}

/* ---- times of elements ------------------------------------------------------------------------------------------- */

export const beginOf = (element: Readonly<TimelineElement>): number | undefined => readTime(element.begin);
/* where an element finishes: its end, its begin for a moment, and never before its begin */
export function finishOf(element: Readonly<TimelineElement>): number | undefined {
  const begin = beginOf(element);
  if (begin === undefined) {
    return undefined;
  }
  const end = element.end === undefined ? undefined : readTime(element.end);
  return Math.max(begin, end ?? begin);
}
/* the first and the last time of a timeline, of the elements whose begin reads; none where none reads */
export function spanOf(doc: ReadonlyDoc): { first: number; last: number } | undefined {
  const begins = doc.elements.flatMap(element => beginOf(element) ?? []);
  if (!begins.length) {
    return undefined;
  }
  const ends = doc.elements.flatMap(element => finishOf(element) ?? []);
  return { first: Math.min(...begins), last: Math.max(...ends) };
}
/* the time an element added at a place begins at: the start of the day */
export const dayAt = (time: number): string => dateText(dayOf(time));

/* ---- adding, relating, removing ---------------------------------------------------------------------------------- */

/* Adds an element, or a moment where it has no end, and answers its name on the canvas. Its times are dates. */
export function addElement(
  doc: TimelineDocument,
  adding: { label?: string; begin: number | string; end?: number | string | null; row: number; link?: string },
): string {
  const begin = typeof adding.begin === 'number' ? dayAt(adding.begin) : adding.begin;
  const end =
    adding.end === undefined || adding.end === null
      ? undefined
      : typeof adding.end === 'number'
        ? dayAt(adding.end)
        : adding.end;
  const element: TimelineElement = {
    id: freshId(doc),
    label: adding.label ?? (end === undefined ? 'New moment' : 'New element'),
    begin,
    ...(end !== undefined ? { end } : {}),
    row: Math.round(adding.row),
    ...(adding.link ? { link: adding.link } : {}),
  };
  return elementKey(doc.elements.push(element) - 1);
}

/* why an element cannot be related to another: itself */
export const SELF = 'An element cannot be connected to itself.';

/* Relates one element to another, by their places, and answers the connection's name on the canvas; two between the
   same pair are allowed, as each says its own. */
export function relate(doc: TimelineDocument, from: number, to: number, label?: string): string {
  if (from === to) {
    throw new Error(SELF);
  }
  giveIds(doc);
  const [source, target] = [doc.elements[from], doc.elements[to]];
  if (!source || !target) {
    throw new Error('A connection is between two elements of the timeline.');
  }
  doc.connections ??= [];
  const made = doc.connections.push({
    id: freshId(doc),
    from: present(source.id, 'source.id'),
    to: present(target.id, 'target.id'),
    ...(label ? { label } : {}),
  });
  return connectionKey(made - 1);
}

/* Adds a new element where a relation that was let go on the empty canvas puts it, and relates the one it was drawn
   from to it, or it to that one where the relation was drawn from its begin; answers the new element. */
export function addRelated(doc: TimelineDocument, from: number, time: number, row: number, backwards = false): string {
  const begin = dayOf(time);
  const made = addElement(doc, { begin, end: begin + LASTS * DAY, row });
  const at = elementAt(doc, made);
  if (backwards) {
    relate(doc, at, from);
  } else {
    relate(doc, from, at);
  }
  return made;
}

/* The element added after another, on its row: 6 days after it ends (or after a moment), 14 days long, related from
   it; today where its times do not read. */
export function addAfter(doc: TimelineDocument, at: number): string {
  const element = doc.elements[at];
  const finish = element && finishOf(element);
  const begin = finish === undefined ? today() : dayOf(finish) + AFTER * DAY;
  const made = addElement(doc, { begin, end: begin + LASTS * DAY, row: element?.row ?? 0 });
  relate(doc, at, elementAt(doc, made));
  return made;
}
/* The element added below another: from the day it begins, one row down, 14 days long, related from it. */
export function addBelow(doc: TimelineDocument, at: number): string {
  const element = doc.elements[at];
  const begin =
    element && beginOf(element) !== undefined ? dayOf(present(beginOf(element), 'beginOf(element)')) : today();
  const made = addElement(doc, { begin, end: begin + LASTS * DAY, row: (element?.row ?? 0) + 1 });
  relate(doc, at, elementAt(doc, made));
  return made;
}

/* the connections of an element, to it and from it */
export const connectionsOf = (doc: ReadonlyDoc, at: number): number[] => {
  const id = doc.elements[at]?.id;
  return (doc.connections ?? []).flatMap((one, place) => (id && (one.from === id || one.to === id) ? [place] : []));
};

/* Takes elements and connections away, by their names on the canvas: an element with every connection to it or from
   it, which no other element of its id holds. Answers what is selected afterwards: nothing. */
export function removeAll(doc: TimelineDocument, keys: readonly string[]): string {
  const elements = new Set(keys.map(key => elementAt(doc, key)).filter(at => at >= 0));
  const connections = new Set(keys.map(key => connectionAt(doc, key)).filter(at => at >= 0));
  const gone = new Set([...elements].flatMap(at => doc.elements[at].id ?? []));
  const kept = doc.elements.filter((_, at) => !elements.has(at));
  /* an id that another element still holds keeps its connections */
  for (const element of kept) {
    if (element.id) {
      gone.delete(element.id);
    }
  }
  doc.elements = kept;
  if (doc.connections) {
    doc.connections = doc.connections.filter(
      (one, at) => !connections.has(at) && !gone.has(one.from) && !gone.has(one.to),
    );
  }
  return '';
}

/* gives a moment an end: a text that reads, not before its begin, in the form of its begin */
export function whyNotEnd(element: Readonly<TimelineElement>, end: string): string | undefined {
  const time = readTime(end);
  if (time === undefined) {
    return `'${end}' is not a time this timeline can read.`;
  }
  if (hasClock(end) !== hasClock(element.begin)) {
    return 'This element uses the other time form; begin and end must both be dates, or both carry a time.';
  }
  const begin = beginOf(element);
  if (begin !== undefined && time < begin) {
    return 'An element cannot end before it begins.';
  }
  return undefined;
}
/* Why a time cannot be the begin of an element, or nothing where it can. */
export function whyNotBegin(element: Readonly<TimelineElement>, begin: string): string | undefined {
  const time = readTime(begin);
  if (time === undefined) {
    return `'${begin}' is not a time this timeline can read.`;
  }
  if (element.end !== undefined && hasClock(begin) !== hasClock(element.end)) {
    return 'This element uses the other time form; begin and end must both be dates, or both carry a time.';
  }
  const end = element.end === undefined ? undefined : readTime(element.end);
  if (end !== undefined && end < time) {
    return 'An element cannot end before it begins.';
  }
  return undefined;
}
/* the end a moment that is given one starts with: its begin as written */
export const endGiven = (element: Readonly<TimelineElement>): string => element.begin;

/* ---- moving and resizing ----------------------------------------------------------------------------------------- */

/* how far a time moves when it is dragged so far: a whole number of days for a date, of seconds for a time of day */
export const snapped = (by: number, text: string | undefined): number =>
  hasClock(text) ? Math.round(by / 1000) * 1000 : Math.round(by / DAY) * DAY;

/* Moves an element by so much time and so many rows, keeping how long it lasts; a time that does not read stays. */
export function moveBy(element: TimelineElement, by: number, rows: number): void {
  const shift = snapped(by, element.begin);
  const begin = readTime(element.begin);
  if (begin !== undefined && shift) {
    element.begin = textLike(begin + shift, element.begin);
  }
  const end = element.end === undefined ? undefined : readTime(element.end);
  if (end !== undefined && shift) {
    element.end = textLike(end + shift, element.end);
  }
  element.row = Math.round(element.row + rows);
}
/* Moves one edge of a period to a time, which stops at the other edge rather than crossing it; a date to the start of
   the nearest day. */
export function resize(element: TimelineElement, edge: 'begin' | 'end', time: number): void {
  const written = element[edge];
  const at = hasClock(written) ? Math.round(time / 1000) * 1000 : Math.round(time / DAY) * DAY;
  const [begin, end] = [readTime(element.begin), element.end === undefined ? undefined : readTime(element.end)];
  if (edge === 'begin') {
    element.begin = textLike(end === undefined ? at : Math.min(at, end), element.begin);
  } else if (element.end !== undefined) {
    element.end = textLike(begin === undefined ? at : Math.max(at, begin), element.end);
  }
}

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
    const fits = (row: number): boolean => !((row < freeFrom.length && freeFrom[row] > item.from) || shunned.has(row));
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
      row = free[0];
    } else {
      const wanted = placed.reduce((sum, value) => sum + value, 0) / placed.length;
      row = [...free].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b)[0];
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
        sum + Math.abs(at[present(rows.get(from), 'rows.get(from)')] - at[present(rows.get(to), 'rows.get(to)')]),
      0,
    );
  let best = length();
  for (let pass = 0; pass < 64; pass++) {
    let kept = false;
    for (let position = 0; position + 1 < at.length; position++) {
      const upper = at.indexOf(position);
      const lower = at.indexOf(position + 1);
      [at[upper], at[lower]] = [at[lower], at[upper]];
      const swapped = length();
      if (swapped < best - 1e-9) {
        best = swapped;
        kept = true;
      } else {
        [at[upper], at[lower]] = [at[lower], at[upper]];
      }
    }
    if (!kept) {
      break;
    }
  }
  return new Map([...rows].map(([id, row]) => [id, at[row]]));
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
const named = (element: Readonly<TimelineElement>): string => `'${element.label || element.id || ''}'`;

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
