/* What a person does to a path dependency graph, with the Toolbox, the Properties, the keys, the context menus and the
   pointer: each changes a document and answers the element to mark afterwards: a letter for what it is ("s" a step,
   "w" a way, "g" something that holds the path) and its place in its list, as "s.2". The agent changes a graph with
   these as a person does, so nothing here reads a page. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import type { PathDocument, PathGravity, PathStep, PathWay } from '../document';
import { ELSEWHERE, LEAST, MOST, ONWARD, PULL, STRENGTH } from '../disk/values';
import { newShortGuid } from '../../../../../core/platform/ids';
import { namesIn } from '../../../../../core/platform/fields';
import { HOLD_BOX, STEP_BOX, GAP, freeAt } from './places';

type Graph = DeepReadonly<PathDocument>;

/* the lists of a graph, by the letter of what they hold */
const LISTS = { s: 'steps', w: 'ways', g: 'gravity' } as const;
export type Letter = keyof typeof LISTS;
const LETTERS = namesIn(LISTS);

/** What an element of the canvas is: the letter of its list and its place in it; nothing for what is none. */
export function placeOf(element: string): { what: Letter; at: number } | undefined {
  const [letter, place] = element.split('.');
  const what = LETTERS.find(one => one === letter);
  const at = Number(place);
  return what && Number.isInteger(at) ? { what, at } : undefined;
}
/** The place in its list of an element of one sort; -1 for another. */
export function placeIn(what: Letter, element: string): number {
  const place = placeOf(element);
  return place?.what === what ? place.at : -1;
}
/** Every element of a graph, as Select All selects it. */
export const elementsOf = (doc: Graph): string[] =>
  LETTERS.flatMap(what => doc[LISTS[what]].map((_, at) => `${what}.${at}`));
/** The id of an element, as a collaboration and a linked item know it. */
export function idOfElement(doc: Graph, element: string): string | undefined {
  const place = placeOf(element);
  return place && doc[LISTS[place.what]][place.at]?.id;
}
/** The element that has an id, the other way about. */
export function elementOfId(doc: Graph, id: string): string | undefined {
  for (const what of LETTERS) {
    const at = doc[LISTS[what]].findIndex(one => one.id === id);
    if (at >= 0) {
      return `${what}.${at}`;
    }
  }
  return undefined;
}
/** An id nothing of a graph has. */
export function freeId(doc: Graph): string {
  let id = newShortGuid();
  while (elementOfId(doc, id) !== undefined) {
    id = newShortGuid();
  }
  return id;
}

/** What something is called that a person did not name. */
export const NEW = { start: 'New start', step: 'New step', gravity: 'New gravity' } as const;
export const whole = (value: number): number => Math.round(Math.min(MOST, Math.max(LEAST, value)));

export const stepNamed = (doc: Graph, id: string): string =>
  doc.steps.find(one => one.id === id)?.name ?? `${id} (no such step)`;
/** What a way is called: its own name, or what it joins. */
export const wayNamed = (doc: Graph, way: DeepReadonly<PathWay>): string =>
  way.name ?? `${stepNamed(doc, way.from)} → ${stepNamed(doc, way.to)}`;
/** The name of an element, as it is typed in place: a way without one has an empty one. */
export function nameOf(doc: Graph, element: string): string | undefined {
  const place = placeOf(element);
  const one = place && doc[LISTS[place.what]][place.at];
  return one ? (one.name ?? '') : undefined;
}

/** Adds a step by the top left corner of its box, moved down or up to where there is room. */
export function addStep(doc: PathDocument, at: Point, name: string = NEW.step): string {
  const place = freeAt(doc, at, STEP_BOX);
  return `s.${doc.steps.push({ id: freeId(doc), name: name.trim() || NEW.step, ...place }) - 1}`;
}
/** Why no way can lead from one step to another; nothing where one can. */
export function whyNotWay(doc: Graph, from: string, to: string): string | null {
  if (from === to) {
    return 'A way leads to another step.';
  }
  const known = (id: string): boolean => doc.steps.some(one => one.id === id);
  return known(from) && known(to) ? null : 'Both ends of a way are steps of this graph.';
}
/** Leads a way from a step to another, and answers the one there is already where there is one. A way beside another
    out of the same step departs further than one that goes on. */
export function addWay(doc: PathDocument, from: number, to: number): string {
  const [one, other] = [doc.steps[from], doc.steps[to]];
  if (!one || !other || whyNotWay(doc, one.id, other.id)) {
    return '';
  }
  const found = doc.ways.findIndex(old => old.from === one.id && old.to === other.id);
  if (found >= 0) {
    return `w.${found}`;
  }
  const beside = doc.ways.some(old => old.from === one.id);
  const way: PathWay = {
    id: freeId(doc),
    from: one.id,
    to: other.id,
    happened: 'unknown',
    pull: PULL,
    distance: beside ? ELSEWHERE : ONWARD,
  };
  return `w.${doc.ways.push(way) - 1}`;
}
/** Adds a step that a way leads to from another: where it is said, or right of that one, beside what is there. */
export function addAfter(doc: PathDocument, from: number, at?: Point, name?: string): string {
  const step = doc.steps[from];
  if (!step) {
    return '';
  }
  const beside = doc.ways.some(old => old.from === step.id);
  const made = addStep(doc, at ?? { x: step.x + GAP.x, y: step.y + (beside ? GAP.y : 0) }, name);
  addWay(doc, from, placeIn('s', made));
  return made;
}
/** Adds another step beside one: from the same step where a way leads to it, and otherwise another start under it. */
export function addBeside(doc: PathDocument, at: number): string {
  const step = doc.steps[at];
  if (!step) {
    return '';
  }
  const before = doc.ways.find(way => way.to === step.id)?.from;
  const from = doc.steps.findIndex(one => one.id === before);
  const place = { x: step.x, y: step.y + GAP.y };
  return from < 0 ? addStep(doc, place, NEW.start) : addAfter(doc, from, place);
}
/** Begins a path: a step it starts at and the one it leads to, both where they are said, or under everything. */
export function addPath(doc: PathDocument, from?: Point, to?: Point): string {
  const start = from ?? {
    x: Math.min(0, ...doc.steps.map(step => step.x)),
    y: doc.steps.length ? Math.max(...doc.steps.map(step => step.y)) + GAP.y : 0,
  };
  const made = addStep(doc, start, NEW.start);
  const [at, step] = [placeIn('s', made), doc.steps[placeIn('s', made)]];
  addAfter(doc, at, to ?? { x: (step?.x ?? 0) + GAP.x, y: step?.y ?? 0 });
  return made;
}
/** Puts a step on a way, which then leads to it; from there the path goes on to where the way led. */
export function splitWay(doc: PathDocument, at: number, place?: Point): string {
  const way = doc.ways[at];
  const [from, to] = [doc.steps.find(one => one.id === way?.from), doc.steps.find(one => one.id === way?.to)];
  if (!way || !from || !to) {
    return '';
  }
  const made = addStep(doc, place ?? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  const id = idOfElement(doc, made) ?? '';
  way.to = id;
  doc.ways.push({
    id: freeId(doc),
    from: id,
    to: to.id,
    happened: way.happened,
    pull: way.pull,
    distance: Math.min(way.distance, ONWARD),
  });
  return made;
}
/** Adds something that holds the path from a step on, by the top left corner of its box, or under the step. */
export function addGravity(doc: PathDocument, step: number, at?: Point, name: string = NEW.gravity): string {
  const one = doc.steps[step];
  if (!one) {
    return '';
  }
  const place = freeAt(doc, at ?? { x: one.x + (STEP_BOX.width - HOLD_BOX.width) / 2, y: one.y + GAP.y }, HOLD_BOX);
  const made: PathGravity = {
    id: freeId(doc),
    name: name.trim() || NEW.gravity,
    step: one.id,
    strength: STRENGTH,
    ...place,
  };
  return `g.${doc.gravity.push(made) - 1}`;
}

/** Joins what was dragged with what it was let go on: two steps by a way, and what holds the path with its step. */
export function join(doc: PathDocument, from: string, to: string): string {
  const [one, other] = [placeOf(from), placeOf(to)];
  if (!one || !other) {
    return '';
  }
  if (one.what === 's' && other.what === 's') {
    return addWay(doc, one.at, other.at);
  }
  const [hold, step] = one.what === 'g' ? [one, other] : [other, one];
  const [held, at] = [doc.gravity[hold.at], doc.steps[step.at]];
  if (hold.what !== 'g' || step.what !== 's' || !held || !at) {
    return '';
  }
  held.step = at.id;
  return `g.${hold.at}`;
}

/** Takes elements away: a step with every way of it and what holds the path from it on. */
export function removeElements(doc: PathDocument, elements: readonly string[]): string {
  const ids = new Set(elements.flatMap(element => idOfElement(doc, element) ?? []));
  doc.steps = doc.steps.filter(one => !ids.has(one.id));
  doc.ways = doc.ways.filter(one => !ids.has(one.id) && !ids.has(one.from) && !ids.has(one.to));
  doc.gravity = doc.gravity.filter(one => !ids.has(one.id) && !ids.has(one.step));
  return '';
}
/** How many ways and things that hold go with an element. */
export function attached(doc: Graph, element: string): number {
  const id = idOfElement(doc, element);
  return (
    doc.ways.filter(one => one.from === id || one.to === id).length + doc.gravity.filter(one => one.step === id).length
  );
}

/** The texts an element has beside its name; an empty one is taken away. */
export type PathText = 'when' | 'note' | 'icon';
/** Sets one of them. */
export function setText(doc: PathDocument, element: string, what: PathText, text: string): string {
  const place = placeOf(element);
  const one: Partial<Record<PathText, string>> | undefined = place && doc[LISTS[place.what]][place.at];
  if (!one || (what === 'when' && place?.what !== 's')) {
    return element;
  }
  if (text.trim()) {
    one[what] = text.trim();
  } else {
    Reflect.deleteProperty(one, what);
  }
  return element;
}
/** Gives an element another name; an empty one changes nothing, but takes that of a way away. */
export function rename(doc: PathDocument, element: string, text: string): string {
  const place = placeOf(element);
  const name = text.trim();
  if (place?.what === 'w') {
    const way = doc.ways[place.at];
    if (way && name) {
      way.name = name;
    } else if (way) {
      delete way.name;
    }
    return element;
  }
  const one: PathStep | PathGravity | undefined = place && doc[place.what === 's' ? 'steps' : 'gravity'][place.at];
  if (one && name) {
    one.name = name;
  }
  return element;
}
/** What a way says; what is not given stays. Of the ways out of one step only one became the main path: another that
    had is one that opened. */
export function setWay(
  doc: PathDocument,
  at: number,
  to: Partial<Pick<PathWay, 'from' | 'to' | 'happened' | 'pull' | 'distance'>>,
): string {
  const way = doc.ways[at];
  if (!way) {
    return '';
  }
  const [from, onto] = [to.from ?? way.from, to.to ?? way.to];
  if (!whyNotWay(doc, from, onto)) {
    [way.from, way.to] = [from, onto];
  }
  way.happened = to.happened ?? way.happened;
  way.pull = whole(to.pull ?? way.pull);
  way.distance = whole(to.distance ?? way.distance);
  if (to.happened === 'taken') {
    for (const other of doc.ways) {
      if (other !== way && other.from === way.from && other.happened === 'taken') {
        other.happened = 'opened';
      }
    }
  }
  return `w.${at}`;
}
/** What something that holds the path says; what is not given stays. */
export function setGravity(doc: PathDocument, at: number, to: Partial<Pick<PathGravity, 'step' | 'strength'>>): string {
  const one = doc.gravity[at];
  if (one) {
    one.step = to.step ?? one.step;
    one.strength = whole(to.strength ?? one.strength);
  }
  return `g.${at}`;
}
/** Turns a way round. */
export function turnRound(doc: PathDocument, at: number): string {
  const way = doc.ways[at];
  if (way) {
    [way.from, way.to] = [way.to, way.from];
  }
  return `w.${at}`;
}
/** Moves a step, or what holds the path, by as far as it was dragged. */
export function moveBy(doc: PathDocument, element: string, dx: number, dy: number): void {
  const place = placeOf(element);
  const one = place?.what === 's' ? doc.steps[place.at] : place?.what === 'g' ? doc.gravity[place.at] : undefined;
  if (one) {
    [one.x, one.y] = [Math.round(one.x + dx), Math.round(one.y + dy)];
  }
}
