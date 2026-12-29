/* An organization structure as a shared document (spec 102, applied to the org chart): each unit and each line an object
   of its own, known by its id, so that a change is the units and lines it adds, changes or takes away, and two
   participants that rename two units at once change two objects. Each keeps its place in its list by a number
   (collaborate's order), so that a unit added by one person and a unit added by another both stay, each where it was
   put. A unit names the unit it belongs to, and a line its units, by their ids, so one whose unit another person took
   away meanwhile stays, and is what the chart reports as naming no unit. Nothing here draws. */
import type { SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { OrgDocument, OrgLine, OrgUnit } from '../../document';
import { freeId, LINE_TYPE_NAMES, UNIT_TYPES } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';

/* a unit (`u.` and its id) and a line (`l.` and its id), each with the number of its place in its list */
export type OrgObject =
  | ({ id: string; t: 'u'; order: number } & Omit<OrgUnit, 'id'>)
  | ({ id: string; t: 'l'; order: number } & Omit<OrgLine, 'id'>);
export type OrgShared = Shared<OrgObject>;
type UnitObject = Extract<OrgObject, { t: 'u' }>;
type LineObject = Extract<OrgObject, { t: 'l' }>;

/* an id a unit or a line may have, short enough that it is one of the protocol with what tells which it is */
const ID = /^\S{1,60}$/;
const MOST_TEXT = 100_000;
const TYPES = new Set<string>(UNIT_TYPES);
const LINE_TYPES = new Set<string>(LINE_TYPE_NAMES);
const KEYS = {
  u: ['id', 't', 'order', 'name', 'type', 'parent', 'lead', 'role', 'about', 'link', 'folded'],
  l: ['id', 't', 'order', 'from', 'to', 'type', 'label'],
} as const;
/* the members of a unit that are texts it may leave out */
const TEXTS = ['lead', 'role', 'about', 'link'] as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfOrg(object: OrgObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one an organization structure can hold */
export function orgOfLine(text: string): OrgObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'u' && t !== 'l') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string' || !object.id.startsWith(`${t}.`) || !ID.test(object.id.slice(2))) {
    return undefined;
  }
  if (!isNumber(object.order)) {
    return undefined;
  }
  if (t === 'u') {
    if (!isText(object.name) || !TYPES.has(object.type as string)) {
      return undefined;
    }
    if (object.parent !== undefined && (typeof object.parent !== 'string' || !ID.test(object.parent))) {
      return undefined;
    }
    for (const key of TEXTS) {
      if (object[key] !== undefined && !isText(object[key])) {
        return undefined;
      }
    }
    if (object.folded !== undefined && typeof object.folded !== 'boolean') {
      return undefined;
    }
    return object as OrgObject;
  }
  if (typeof object.from !== 'string' || typeof object.to !== 'string') {
    return undefined;
  }
  if (!ID.test(object.from) || !ID.test(object.to)) {
    return undefined;
  }
  if (!LINE_TYPES.has(object.type as string)) {
    return undefined;
  }
  if (object.label !== undefined && !isText(object.label)) {
    return undefined;
  }
  return object as OrgObject;
}

export const ORG_LINES: Lines<OrgObject> = { lineOf: lineOfOrg, objectOf: orgOfLine };

/* what a unit holds beside its id, its members in their order and none it leaves out */
const unitMembers = (unit: Omit<OrgUnit, 'id'>): Omit<OrgUnit, 'id'> => ({
  name: unit.name,
  type: unit.type,
  ...(unit.parent !== undefined ? { parent: unit.parent } : {}),
  ...(unit.lead !== undefined ? { lead: unit.lead } : {}),
  ...(unit.role !== undefined ? { role: unit.role } : {}),
  ...(unit.about !== undefined ? { about: unit.about } : {}),
  ...(unit.link !== undefined ? { link: unit.link } : {}),
  ...(unit.folded ? { folded: true } : {}),
});
const lineMembers = (line: Omit<OrgLine, 'id'>): Omit<OrgLine, 'id'> => ({
  from: line.from,
  to: line.to,
  type: line.type,
  ...(line.label !== undefined ? { label: line.label } : {}),
});

/* the chart, made of its objects: its units and lines, each list by the numbers of their places */
export function orgDocOf(shared: OrgShared): OrgDocument {
  const sorted = <O extends OrgObject>(t: O['t']): O[] =>
    shared.objects.filter((object): object is O => object.t === t).sort((a, b) => a.order - b.order);
  return {
    units: sorted<UnitObject>('u').map((unit): OrgUnit => ({ id: unit.id.slice(2), ...unitMembers(unit) })),
    lines: sorted<LineObject>('l').map((line): OrgLine => ({ id: line.id.slice(2), ...lineMembers(line) })),
  };
}

/* The chart with an id for every unit and line that has none it can be shared by: one that is empty, too long, or held
   already by a unit or line before it gets a new one, and what named a unit by the id it no longer has names it by its
   new one. */
export function withIds(given: OrgDocument): OrgDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const unit of doc.units) {
    if (!ID.test(unit.id) || taken.has(unit.id)) {
      const id = freeId(doc);
      if (unit.id && !renamed.has(unit.id) && !taken.has(unit.id)) {
        renamed.set(unit.id, id);
      }
      unit.id = id;
    }
    taken.add(unit.id);
  }
  for (const unit of doc.units) {
    if (unit.parent !== undefined) {
      unit.parent = renamed.get(unit.parent) ?? unit.parent;
    }
  }
  for (const line of doc.lines) {
    if (!ID.test(line.id) || taken.has(line.id)) {
      line.id = freeId(doc);
    }
    taken.add(line.id);
    line.from = renamed.get(line.from) ?? line.from;
    line.to = renamed.get(line.to) ?? line.to;
  }
  return doc;
}

/* The objects of a chart a person changed, keeping the numbers of the units and lines that kept their places. The
   numbers are collaborate's (ordersOf, what it hands the tool's form). */
export function orgSharedOf(ordersOf: SharingKit['ordersOf'], given: OrgDocument, before?: OrgShared): OrgShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const unitIds = doc.units.map(unit => `u.${unit.id}`);
  const lineIds = doc.lines.map(line => `l.${line.id}`);
  const unitOrders = ordersOf(unitIds, was);
  const lineOrders = ordersOf(lineIds, was);
  return {
    objects: [
      ...doc.units.map((unit, at): OrgObject => ({
        id: nth(unitIds, at),
        t: 'u',
        order: nth(unitOrders, at),
        ...unitMembers(unit),
      })),
      ...doc.lines.map((line, at): OrgObject => ({
        id: nth(lineIds, at),
        t: 'l',
        order: nth(lineOrders, at),
        ...lineMembers(line),
      })),
    ],
  };
}

/* whether a chart is to be written once before it is shared: one whose units or lines have no id it can be shared by */
export function orgNeedsIds(doc: OrgDocument): boolean {
  const seen = new Set<string>();
  return [...doc.units, ...doc.lines].some(one => {
    if (!ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}

/* an organization structure */
export const isOrgDocument = (value: unknown): value is OrgDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as OrgDocument).units) &&
  Array.isArray((value as OrgDocument).lines);
