/* A timeline as a shared document (spec 102, applied to the timeline): each element and each connection an object of
   its own, so that two participants that move two elements at once change two objects, and a connection names the
   elements it joins by their ids, which do not change when another is added or taken away. Each keeps its id in the
   file (`id`), which is how it is known again in the document a person changed, and its place among the others by a
   number, so that one that is added changes nothing of the others. Nothing here draws. */
import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { TimelineDocument } from '../../document';
import { isId, newId } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';

export type TimelineObject =
  | { id: string; t: 'e'; order: number; label: string; begin: string; end?: string; row: number; link?: string }
  | { id: string; t: 'c'; order: number; from: string; to: string; label?: string };
export type TimelineShared = Shared<TimelineObject>;

const ELEMENT = 'e.';
const CONNECTION = 'c.';
const MOST_TEXT = 100_000;
const KEYS = {
  e: ['id', 't', 'order', 'label', 'begin', 'end', 'row', 'link'],
  c: ['id', 't', 'order', 'from', 'to', 'label'],
} as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* whether a value is a timeline as the tool reads one */
export const isTimeline = (value: unknown): value is TimelineDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as TimelineDocument).elements) &&
  ((value as TimelineDocument).connections === undefined || Array.isArray((value as TimelineDocument).connections));

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfTimeline(object: TimelineObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a timeline can hold */
export function timelineOfLine(line: string): TimelineObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'e' && t !== 'c') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  const prefix = t === 'e' ? ELEMENT : CONNECTION;
  if (typeof object.id !== 'string' || !object.id.startsWith(prefix) || !isId(object.id.slice(prefix.length))) {
    return undefined;
  }
  if (!isNumber(object.order)) {
    return undefined;
  }
  if (object.label !== undefined && !isText(object.label)) {
    return undefined;
  }
  if (t === 'e') {
    if (!isText(object.label) || !isText(object.begin) || !Number.isInteger(object.row)) {
      return undefined;
    }
    if (object.end !== undefined && !isText(object.end)) {
      return undefined;
    }
    if (object.link !== undefined && !isText(object.link)) {
      return undefined;
    }
    return object as TimelineObject;
  }
  if (!isText(object.from) || !isText(object.to)) {
    return undefined;
  }
  return object as TimelineObject;
}

export const TIMELINE_LINES: Lines<TimelineObject> = { lineOf: lineOfTimeline, objectOf: timelineOfLine };

/* the timeline, made of its objects: each kind in the order of its numbers */
export function timelineDocOf(shared: TimelineShared): TimelineDocument {
  const of = <T extends TimelineObject['t']>(t: T) =>
    shared.objects
      .filter((object): object is Extract<TimelineObject, { t: T }> => object.t === t)
      .sort((a, b) => a.order - b.order);
  return {
    timeline: 1,
    elements: of('e').map(one => ({
      id: one.id.slice(ELEMENT.length),
      label: one.label,
      begin: one.begin,
      ...(one.end !== undefined ? { end: one.end } : {}),
      row: one.row,
      ...(one.link !== undefined ? { link: one.link } : {}),
    })),
    connections: of('c').map(one => ({
      id: one.id.slice(CONNECTION.length),
      from: one.from,
      to: one.to,
      ...(one.label !== undefined ? { label: one.label } : {}),
    })),
  };
}

/* The objects of a timeline a person changed, keeping the numbers of what kept its place. One without an id, or with
   one another has, gets a new one. */
export function timelineSharedOf(
  ordersOf: SharingKit['ordersOf'],
  doc: TimelineDocument,
  before?: TimelineShared,
): TimelineShared {
  const taken = new Set<string>();
  const idOf = (id: string | undefined, prefix: string): string => {
    let made = isId(id) && !taken.has(prefix + id) ? id : newId();
    while (taken.has(prefix + made)) {
      made = newId();
    }
    taken.add(prefix + made);
    return prefix + made;
  };
  const elements = doc.elements.map(one => idOf(one.id, ELEMENT));
  const connections = (doc.connections ?? []).map(one => idOf(one.id, CONNECTION));
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const [elementOrders, connectionOrders] = [ordersOf(elements, was), ordersOf(connections, was)];
  return {
    objects: [
      ...doc.elements.map((one, at): TimelineObject => ({
        id: nth(elements, at),
        t: 'e',
        order: nth(elementOrders, at),
        label: one.label,
        begin: one.begin,
        ...(one.end !== undefined ? { end: one.end } : {}),
        row: one.row,
        ...(one.link !== undefined ? { link: one.link } : {}),
      })),
      ...(doc.connections ?? []).map((one, at): TimelineObject => ({
        id: nth(connections, at),
        t: 'c',
        order: nth(connectionOrders, at),
        from: one.from,
        to: one.to,
        ...(one.label !== undefined ? { label: one.label } : {}),
      })),
    ],
  };
}
