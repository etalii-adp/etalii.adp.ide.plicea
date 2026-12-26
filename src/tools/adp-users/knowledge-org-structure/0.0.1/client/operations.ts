/* What a person does to an organization structure, with the Toolbox, the Properties, the keys, the context menus and
   the pointer: each changes a document and answers the element to mark afterwards ("u.2" a unit, "l.0" a line, ""
   nothing). A unit and a line get an id when they are made, by which a unit names the unit it belongs to and a line its
   two units, and the changes of several people are told apart while the chart is shared (spec 102). The order of the
   units under one unit is their order in the list of units. The agent changes a chart with these as a person does, so
   nothing here reads a page. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { LineKind, OrgDocument, OrgLine, OrgUnit, UnitSort, UnitKind } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';

type Doc = OrgDocument;
type Read = DeepReadonly<OrgDocument>;

/* each type of unit: what it is called, its sort, its icon, and the type a unit added under it is of */
export const TYPES: Readonly<Record<UnitKind, { label: string; sort: UnitSort; icon: string; below: UnitKind }>> = {
  organization: { label: 'Organization', sort: 'structure', icon: 'building', below: 'division' },
  division: { label: 'Division', sort: 'structure', icon: 'layers', below: 'department' },
  department: { label: 'Department', sort: 'structure', icon: 'briefcase', below: 'team' },
  team: { label: 'Team', sort: 'structure', icon: 'users', below: 'person' },
  position: { label: 'Position', sort: 'people', icon: 'badge', below: 'person' },
  person: { label: 'Person', sort: 'people', icon: 'user', below: 'person' },
  function: { label: 'Function', sort: 'logical', icon: 'wrench', below: 'person' },
  committee: { label: 'Committee', sort: 'logical', icon: 'balance', below: 'person' },
  project: { label: 'Project', sort: 'logical', icon: 'flag', below: 'person' },
};
export const UNIT_TYPES = Object.keys(TYPES) as UnitKind[];
/* each sort: what it is called, and the colour of its units */
export const SORTS: Readonly<Record<UnitSort, { label: string; colour: string }>> = {
  structure: { label: 'Structure', colour: 'blue' },
  people: { label: 'People', colour: 'green' },
  logical: { label: 'Logical', colour: 'purple' },
};
/* each type of line: what it is called, and what it says from one unit to the other */
export const LINE_TYPES: Readonly<Record<LineKind, { label: string; says: string }>> = {
  dotted: { label: 'Dotted line', says: 'reports with a dotted line to' },
  member: { label: 'Membership', says: 'is a member of' },
  'works-with': { label: 'Works with', says: 'works with' },
};
export const LINE_TYPE_NAMES = Object.keys(LINE_TYPES) as LineKind[];

/* what a unit is called that a person did not name */
export const newName = (type: UnitKind): string => `New ${TYPES[type].label.toLowerCase()}`;
/* the type of a unit, where it says one the tool knows; a team where it does not */
export const typeOf = (type: string | undefined): UnitKind =>
  type !== undefined && Object.hasOwn(TYPES, type) ? (type as UnitKind) : 'team';
export const sortOf = (type: string | undefined): UnitSort => TYPES[typeOf(type)].sort;
/* the colour of a unit, that of its sort */
export const colourOf = (type: string | undefined): string => `var(--${SORTS[sortOf(type)].colour})`;
/* what the one who leads a unit is called, by its type */
export const leadWord = (type: string | undefined): string => (typeOf(type) === 'position' ? 'Held by' : 'Led by');
/* the second line of a unit: a person's role, and otherwise who leads it */
export const subtitleOf = (unit: DeepReadonly<OrgUnit>): string =>
  (typeOf(unit.type) === 'person' ? unit.role : unit.lead) ?? '';

/* A new id of a unit or a line: a ShortGuid, as every id (src/core/platform/ids.ts). */
export const newOrgId = newShortGuid;
/* an id that no unit nor line of a chart has */
export function freeId(doc: Read): string {
  const taken = new Set([...doc.units.map(unit => unit.id), ...doc.lines.map(line => line.id)]);
  let id = newOrgId();
  while (taken.has(id)) {
    id = newOrgId();
  }
  return id;
}

/* the place of the unit of an id: the first that has it; -1 where none has */
export const unitOf = (doc: Read, id: string | undefined): number =>
  id === undefined ? -1 : doc.units.findIndex(unit => unit.id === id);

/* How the units of a chart are composed, worked out once: the unit each belongs to as it is drawn (-1 for one at the
   top), the units under each in their order, the units at the top, and the loops of units that each belong to the next.
   A unit that names no unit it belongs to, one that is not there, or itself, is at the top; of a loop, the first in
   the list is at the top, and the others under it as they name each other. */
export interface Tree {
  parent: number[];
  children: number[][];
  tops: number[];
  loops: number[][];
}
/* The units of an organization as a tree, from the lines between them. */
export function treeOf(doc: Read): Tree {
  const first = new Map<string, number>();
  doc.units.forEach((unit, at) => {
    if (!first.has(unit.id)) {
      first.set(unit.id, at);
    }
  });
  const parent = doc.units.map((unit, at) => {
    const up = unit.parent === undefined ? -1 : (first.get(unit.parent) ?? -1);
    return up === at ? -1 : up;
  });
  /* the loops: walk up from each unit not walked yet, marking the walk; a walk that meets itself closed a loop */
  const state = doc.units.map(() => 0);
  const loops: number[][] = [];
  doc.units.forEach((_, start) => {
    const path: number[] = [];
    let at = start;
    while (at >= 0 && state[at] === 0) {
      state[at] = 1;
      path.push(at);
      at = parent[at];
    }
    if (at >= 0 && state[at] === 1) {
      loops.push(path.slice(path.indexOf(at)));
    }
    for (const one of path) {
      state[one] = 2;
    }
  });
  for (const loop of loops) {
    parent[Math.min(...loop)] = -1;
  }
  const children = doc.units.map((): number[] => []);
  const tops: number[] = [];
  parent.forEach((up, at) => (up < 0 ? tops : children[up]).push(at));
  return { parent, children, tops, loops };
}
/* the unit a unit belongs to as it is drawn; -1 at the top */
export const parentOf = (doc: Read, at: number): number => treeOf(doc).parent[at] ?? -1;
export const isTop = (doc: Read, at: number): boolean => parentOf(doc, at) < 0;
/* the units at the top, in their order */
export const topsOf = (doc: Read): number[] => treeOf(doc).tops;
/* the units that belong to a unit, in their order */
export const childrenOf = (doc: Read, at: number): number[] => treeOf(doc).children[at] ?? [];
/* every unit under a unit, however deep */
export function under(doc: Read, at: number, tree = treeOf(doc)): number[] {
  const found: number[] = [];
  const walk = (from: number): void => {
    for (const child of tree.children[from] ?? []) {
      found.push(child);
      walk(child);
    }
  };
  walk(at);
  return found;
}
/* the units it belongs to, from the one above it to the top */
export function above(doc: Read, at: number, tree = treeOf(doc)): number[] {
  const found: number[] = [];
  for (let up = tree.parent[at] ?? -1; up >= 0; up = tree.parent[up]) {
    found.push(up);
  }
  return found;
}
/* the lines from or to a unit, by their places */
export function linesOf(doc: Read, at: number): number[] {
  const id = doc.units[at]?.id;
  if (id === undefined) {
    return [];
  }
  return doc.lines.flatMap((line, place) => (line.from === id || line.to === id ? [place] : []));
}

/* A new unit of a type under the unit of an id (at the top where there is none), after the units under it, or right
   after the unit at after; answers it as the element to mark. */
export function addUnit(doc: Doc, type: UnitKind, parent?: string, name?: string, after?: number): string {
  const unit: OrgUnit = { id: freeId(doc), name: name?.trim() || newName(type), type };
  if (parent !== undefined && unitOf(doc, parent) >= 0) {
    unit.parent = parent;
  }
  if (after !== undefined && doc.units[after]) {
    doc.units.splice(after + 1, 0, unit);
    return `u.${after + 1}`;
  }
  const at = unitOf(doc, parent);
  if (at >= 0) {
    delete doc.units[at].folded;
  }
  return `u.${doc.units.push(unit) - 1}`;
}
/* Tab: a unit under one, of the type its type takes below it; Enter: one beside it, of its type, right after it */
export function addBelow(doc: Doc, at: number, type?: UnitKind): string {
  const unit = doc.units[at];
  if (!unit) {
    return addUnit(doc, type ?? 'organization');
  }
  return addUnit(doc, type ?? TYPES[typeOf(unit.type)].below, unit.id);
}
/* Adds a unit beside the one at a place, under the same parent, and says its id. */
export function addBeside(doc: Doc, at: number, type?: UnitKind): string {
  const unit = doc.units[at];
  if (!unit) {
    return addUnit(doc, type ?? 'organization');
  }
  const parent = parentOf(doc, at);
  return addUnit(doc, type ?? typeOf(unit.type), parent >= 0 ? doc.units[parent].id : undefined, undefined, at);
}

/* Why a unit cannot belong to another (to the top where there is none); nothing where it can. */
export function whyNotUnder(doc: Read, at: number, parent: number | undefined): string | null {
  if (!doc.units[at]) {
    return 'There is no such unit.';
  }
  if (parent === undefined || parent < 0) {
    return null;
  }
  if (!doc.units[parent]) {
    return 'There is no such unit to go under.';
  }
  if (parent === at) {
    return 'A unit cannot belong to itself.';
  }
  if (under(doc, at).includes(parent)) {
    return 'A unit cannot belong to a unit that belongs to it.';
  }
  return null;
}
/* Makes a unit belong to another (or go to the top, where none is given), last of the units under it, with everything
   under it; answers it, or nothing where it cannot. */
export function moveUnder(doc: Doc, at: number, parent: number | undefined): string {
  if (whyNotUnder(doc, at, parent)) {
    return '';
  }
  const [unit] = doc.units.splice(at, 1);
  const into = parent !== undefined && parent >= 0 ? doc.units[parent > at ? parent - 1 : parent] : undefined;
  if (into) {
    unit.parent = into.id;
    delete into.folded;
  } else {
    delete unit.parent;
  }
  return `u.${doc.units.push(unit) - 1}`;
}
/* Moves a unit before (-1) or after (1) the unit beside it under the same unit; answers it where it is then. */
export function moveAmong(doc: Doc, at: number, step: -1 | 1): string {
  const parent = parentOf(doc, at);
  const siblings = isTop(doc, at) ? topsOf(doc) : childrenOf(doc, parent);
  const place = siblings.indexOf(at);
  const other = siblings[place + step];
  if (place < 0 || other === undefined) {
    return `u.${at}`;
  }
  const [unit] = doc.units.splice(at, 1);
  /* before the other where it goes earlier, after it where it goes later; the other's place moved where it was after */
  const otherNow = other > at ? other - 1 : other;
  const to = step < 0 ? otherNow : otherNow + 1;
  doc.units.splice(to, 0, unit);
  return `u.${to}`;
}
/* why a unit cannot move before (-1) or after (1) the unit beside it */
export function whyNotAmong(doc: Read, at: number, step: -1 | 1): string | null {
  const siblings = isTop(doc, at) ? topsOf(doc) : childrenOf(doc, parentOf(doc, at));
  const place = siblings.indexOf(at);
  return siblings[place + step] === undefined ? (step < 0 ? 'It is the first.' : 'It is the last.') : null;
}
/* the units a unit can go under, each with how deep it is, in the order they are drawn; the top first */
export function placesFor(doc: Read, at: number): Array<{ at: number; depth: number }> {
  const places: Array<{ at: number; depth: number }> = [];
  const walk = (from: number, depth: number): void => {
    places.push({ at: from, depth });
    for (const child of childrenOf(doc, from)) {
      if (!places.some(one => one.at === child)) {
        walk(child, depth + 1);
      }
    }
  };
  for (const top of topsOf(doc)) {
    walk(top, 0);
  }
  return places.filter(place => place.at !== at);
}

/* Takes a unit away: with everything under it, and every line from or to any of them; or, where kept is true, alone,
   the units under it going to the unit above it. */
export function removeUnit(doc: Doc, at: number, kept = false): void {
  const unit = doc.units[at];
  if (!unit) {
    return;
  }
  if (kept) {
    for (const child of childrenOf(doc, at)) {
      if (unit.parent !== undefined && unitOf(doc, unit.parent) >= 0) {
        doc.units[child].parent = unit.parent;
      } else {
        delete doc.units[child].parent;
      }
    }
  }
  const going = new Set([at, ...(kept ? [] : under(doc, at))]);
  const ids = new Set([...going].map(place => doc.units[place].id));
  doc.units = doc.units.filter((_, place) => !going.has(place));
  doc.lines = doc.lines.filter(line => !ids.has(line.from) && !ids.has(line.to));
}
/* Takes several elements away at once: the lines first, then the units with what is under them. */
export function removeElements(doc: Doc, elements: readonly string[]): string {
  const places = (what: string): number[] =>
    elements
      .filter(element => element.startsWith(what + '.'))
      .map(element => Number(element.slice(2)))
      .sort((a, b) => b - a);
  const units = places('u').map(at => doc.units[at]?.id);
  for (const at of places('l')) {
    doc.lines.splice(at, 1);
  }
  for (const id of units) {
    const at = unitOf(doc, id);
    if (at >= 0) {
      removeUnit(doc, at);
    }
  }
  return '';
}

/* hides or shows what is under a unit */
export function toggleFold(doc: Doc, at: number): string {
  const unit = doc.units[at];
  if (!unit) {
    return '';
  }
  if (unit.folded) {
    delete unit.folded;
  } else if (childrenOf(doc, at).length) {
    unit.folded = true;
  }
  return `u.${at}`;
}
/* hides what is under every unit that has something, or shows it all */
export function foldAll(doc: Doc, folded: boolean): void {
  doc.units.forEach((unit, at) => {
    if (folded && childrenOf(doc, at).length) {
      unit.folded = true;
    } else {
      delete unit.folded;
    }
  });
}
/* whether a unit shows: none it belongs to hides what is under it */
export const shows = (doc: Read, at: number): boolean => !above(doc, at).some(up => doc.units[up].folded);

/* Why a line between two units cannot be, by their ids; nothing where it can. */
export function whyNotLine(doc: Read, from: string, to: string, type: LineKind): string | null {
  if (from === to) {
    return 'A line joins two units, not a unit with itself.';
  }
  if (unitOf(doc, from) < 0 || unitOf(doc, to) < 0) {
    return 'Both ends of a line must be units of this chart.';
  }
  if (doc.lines.some(line => line.type === type && line.from === from && line.to === to)) {
    return `There is a ${LINE_TYPES[type].label.toLowerCase()} between those two already.`;
  }
  return null;
}
/* Makes a line from one unit to another, by their places, and answers it; nothing where it cannot be. */
export function addLine(doc: Doc, from: number, to: number, type: LineKind = 'dotted', label?: string): string {
  const [one, other] = [doc.units[from]?.id, doc.units[to]?.id];
  if (one === undefined || other === undefined || whyNotLine(doc, one, other, type)) {
    return '';
  }
  const line: OrgLine = {
    id: freeId(doc),
    from: one,
    to: other,
    type,
    ...(label?.trim() ? { label: label.trim() } : {}),
  };
  return `l.${doc.lines.push(line) - 1}`;
}
/* turns a line round: what it was from, it is to */
export function turnLine(doc: Doc, place: number): string {
  const line = doc.lines[place];
  if (line) {
    [line.from, line.to] = [line.to, line.from];
  }
  return `l.${place}`;
}
/* the name of a unit, or the label of a line, typed in; an empty name is the new name of its type, an empty label none */
export function relabel(doc: Doc, element: string, text: string): void {
  const [what, place] = element.split('.');
  const typed = text.trim();
  const unit = what === 'u' ? doc.units[Number(place)] : undefined;
  if (unit) {
    unit.name = typed || newName(typeOf(unit.type));
  }
  const line = what === 'l' ? doc.lines[Number(place)] : undefined;
  if (line) {
    if (typed) {
      line.label = typed;
    } else {
      delete line.label;
    }
  }
}

/* every element of a chart, as Select All selects it */
export const elementsOf = (doc: Read): string[] => [
  ...doc.units.map((_, at) => `u.${at}`),
  ...doc.lines.map((_, at) => `l.${at}`),
];
/* the id of a unit or line an element names, as a collaboration knows it, and the element of an id */
export function idOfElement(doc: Read, element: string): string | undefined {
  const [what, place] = element.split('.');
  return what === 'u' ? doc.units[Number(place)]?.id : what === 'l' ? doc.lines[Number(place)]?.id : undefined;
}
/* The element of the chart an id is of, a unit or a line, or nothing where there is none. */
export function elementOfId(doc: Read, id: string): string | undefined {
  const unit = unitOf(doc, id);
  if (unit >= 0) {
    return `u.${unit}`;
  }
  const line = doc.lines.findIndex(one => one.id === id);
  return line >= 0 ? `l.${line}` : undefined;
}

/* What is wrong with a chart: each a warning at its element, as the rest of the chart still draws. First every unit or
   line with no id or one held before, units before lines; then a unit that names a unit it belongs to that is not
   there, units that belong to each other in a loop, and lines that name no unit or join a unit with itself. */
export interface Finding {
  code: string;
  element: string;
  message: string;
}
/* The findings of an organization chart: ids that are missing or twice, and lines that lead nowhere. */
export function findingsOf(doc: Read): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const ided = (id: string, element: string, missing: string): void => {
    if (!id) {
      findings.push({ code: 'org.missing-id', element, message: missing });
    } else if (seen.has(id)) {
      findings.push({
        code: 'org.duplicate-id',
        element,
        message: `The id '${id}' is declared more than once, which makes every reference to it ambiguous.`,
      });
    } else {
      seen.add(id);
    }
  };
  doc.units.forEach((unit, at) => {
    ided(unit.id, `u.${at}`, `'${unit.name}' has no id, so nothing can belong to it, select or link it.`);
  });
  doc.lines.forEach((line, at) => {
    ided(line.id, `l.${at}`, 'A line has no id, so nothing can select or change it.');
  });
  doc.units.forEach((unit, at) => {
    if (unit.parent === undefined) {
      return;
    }
    if (unit.parent === unit.id) {
      findings.push({ code: 'org.self-parent', element: `u.${at}`, message: `'${unit.name}' belongs to itself.` });
    } else if (unitOf(doc, unit.parent) < 0) {
      findings.push({
        code: 'org.dangling-parent',
        element: `u.${at}`,
        message: `'${unit.name}' belongs to '${unit.parent}', and no unit with that id is in this chart; it is shown at the top.`,
      });
    }
  });
  for (const loop of treeOf(doc).loops) {
    findings.push({
      code: 'org.loop',
      element: `u.${Math.min(...loop)}`,
      message: `${[...loop]
        .sort((a, b) => a - b)
        .map(one => `'${doc.units[one].name}'`)
        .join(', ')} belong to each other in a loop; the first is shown at the top.`,
    });
  }
  doc.lines.forEach((line, at) => {
    for (const end of [line.from, line.to]) {
      if (end && unitOf(doc, end) < 0) {
        findings.push({
          code: 'org.dangling-line',
          element: `l.${at}`,
          message: `A line names '${end}', and no unit with that id is in this chart.`,
        });
      }
    }
    if (line.from && line.from === line.to) {
      findings.push({
        code: 'org.self-line',
        element: `l.${at}`,
        message: `A line joins '${line.from}' with itself, which says nothing about how units work together.`,
      });
    }
  });
  return findings;
}
