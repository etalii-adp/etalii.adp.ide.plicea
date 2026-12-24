/* What a person does to a cascading dependency graph, with the Toolbox, the Properties, the keys, the context menus and
   the pointer: each changes a document and answers the element to mark afterwards ("e.2" an element, "d.0" a
   dependency, "" nothing). An element and a dependency get an id when they are made, by which a dependency names its
   elements and the changes of several people are told apart while the graph is shared (spec 102). The agent changes a
   graph with these as a person does, so nothing here reads a page. */
import type { DeepReadonly, Point } from '../../../../../core/client/common/tool/kit';
import type { CascadingDocument, CascadingElement, CascadingRoute } from '../document';
import { KNOCKOUT, LEAST, MOST, STRAIGHT } from '../disk/values';
import { newShortGuid } from '../../../../../core/platform/ids';

/* How a graph is drawn: an element is a box 150 by 110 with its top left corner at (x, y); one added beside another is
   220 further to the right, and one added under another 160 further down. */
export const BOX = { width: 150, height: 110 } as const;
export const STEP = { x: 220, y: 160 } as const;
/* what an element is called that a person did not name */
export const NEW_ELEMENT = 'New element';

/* A new id of an element or a dependency: a ShortGuid, as every id (src/core/platform/ids.ts). */
export const newCascadingId = newShortGuid;
/* an id that no element nor dependency of a graph has */
export function freeId(doc: DeepReadonly<CascadingDocument>): string {
  const taken = new Set([...doc.elements.map(one => one.id), ...doc.dependencies.map(one => one.id)]);
  let id = newCascadingId();
  while (taken.has(id)) {
    id = newCascadingId();
  }
  return id;
}
/* a place, kept with one decimal at most */
const placeOf = (value: number): number => {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
};
/* a threshold, a whole number from 0 to 100 */
export const percent = (value: number): number => Math.min(MOST, Math.max(LEAST, Math.round(value)));

/* the place of the element of an id: the first that has it; -1 where none has */
export const elementAt = (doc: DeepReadonly<CascadingDocument>, id: string): number =>
  doc.elements.findIndex(element => element.id === id);
/* the dependencies from or to the element at a place, by their places */
export function attached(doc: DeepReadonly<CascadingDocument>, at: number): number[] {
  const id = doc.elements[at]?.id;
  if (id === undefined || elementAt(doc, id) !== at) {
    return [];
  }
  return doc.dependencies.flatMap((one, place) => (one.from === id || one.to === id ? [place] : []));
}

/* A new element, called name, with the top left corner of its box at a place; answers it as the element to mark. */
export function addElement(doc: CascadingDocument, x: number, y: number, name = NEW_ELEMENT): string {
  const element: CascadingElement = {
    id: freeId(doc),
    name: name.trim() || NEW_ELEMENT,
    x: placeOf(x),
    y: placeOf(y),
    knockout: KNOCKOUT,
  };
  return `e.${doc.elements.push(element) - 1}`;
}
/* an element dropped from the Toolbox, or added at a point of the canvas: the middle of its box at the point */
export const addElementAt = (doc: CascadingDocument, at: Point, name = NEW_ELEMENT): string =>
  addElement(doc, at.x - BOX.width / 2, at.y - BOX.height / 2, name);
/* Tab: an element to the right of one; Enter: one under it */
export function addRight(doc: CascadingDocument, at: number): string {
  const element = doc.elements[at];
  return element ? addElement(doc, element.x + STEP.x, element.y) : addElement(doc, 0, 0);
}
/* Adds an element under the one at a place, or at the start where there is none, and says its id. */
export function addBelow(doc: CascadingDocument, at: number): string {
  const element = doc.elements[at];
  return element ? addElement(doc, element.x, element.y + STEP.y) : addElement(doc, 0, 0);
}
/* where an element goes that is added with no place: to the right of the one marked, and otherwise under every one */
export function placeForNew(doc: DeepReadonly<CascadingDocument>, picked?: number): Point {
  const element = picked === undefined ? undefined : doc.elements[picked];
  if (element) {
    return { x: element.x + STEP.x, y: element.y };
  }
  return doc.elements.length
    ? { x: Math.min(...doc.elements.map(one => one.x)), y: Math.max(...doc.elements.map(one => one.y)) + STEP.y }
    : { x: 0, y: 0 };
}

/* Why a dependency of one element on another cannot be made; nothing where it can. from is the input, to the element
   that depends on it. */
export function whyNotDependency(doc: DeepReadonly<CascadingDocument>, from: string, to: string): string | null {
  if (from === to) {
    return 'An element cannot depend on itself.';
  }
  if (elementAt(doc, from) < 0 || elementAt(doc, to) < 0) {
    return 'Both ends of a dependency must be elements of this graph.';
  }
  return null;
}
/* Makes the dependency of the element at to on the element at from, and answers it as the element to mark: the one
   there is already where those two have one; nothing where it cannot be. */
export function addDependency(doc: CascadingDocument, from: number, to: number): string {
  const [input, dependent] = [doc.elements[from]?.id, doc.elements[to]?.id];
  if (input === undefined || dependent === undefined || whyNotDependency(doc, input, dependent)) {
    return '';
  }
  const found = doc.dependencies.findIndex(one => one.from === input && one.to === dependent);
  if (found >= 0) {
    return `d.${found}`;
  }
  return `d.${doc.dependencies.push({ id: freeId(doc), from: input, to: dependent }) - 1}`;
}
/* A drag from an element's anchor that was let go on the empty canvas: a new element there, and the dependency, as one
   change. From the right anchor (out) the new element depends on the dragged one; from the left anchor (in) the
   dragged one depends on the new one. Answers the new element. */
export function addDependencyToNew(doc: CascadingDocument, at: number, out: boolean, point: Point): string {
  if (!doc.elements[at]) {
    return '';
  }
  const made = addElementAt(doc, point);
  const place = Number(made.slice(2));
  addDependency(doc, out ? at : place, out ? place : at);
  return made;
}

/* Takes an element away with every dependency to or from it. */
export function removeElement(doc: CascadingDocument, at: number): void {
  const going = new Set(attached(doc, at));
  if (!doc.elements[at]) {
    return;
  }
  doc.elements.splice(at, 1);
  doc.dependencies = doc.dependencies.filter((_, place) => !going.has(place));
}
/* Takes several away at once: the dependencies first, then the elements with theirs. */
export function removeElements(doc: CascadingDocument, elements: readonly string[]): string {
  const places = (what: string): number[] =>
    elements
      .filter(element => element.startsWith(what + '.'))
      .map(element => Number(element.slice(2)))
      .sort((a, b) => b - a);
  const ids = places('e').map(at => doc.elements[at]?.id);
  for (const at of places('d')) {
    doc.dependencies.splice(at, 1);
  }
  for (const id of ids) {
    const at = id === undefined ? -1 : elementAt(doc, id);
    if (at >= 0) {
      removeElement(doc, at);
    }
  }
  return '';
}
/* moves an element by as far as it was dragged */
export function moveElement(doc: CascadingDocument, at: number, dx: number, dy: number): void {
  const element = doc.elements[at];
  if (!element) {
    return;
  }
  element.x = placeOf(element.x + dx);
  element.y = placeOf(element.y + dy);
}
/* turns a dependency round: the input depends on what depended on it */
export function turn(doc: CascadingDocument, place: number): string {
  const one = doc.dependencies[place];
  if (one) {
    [one.from, one.to] = [one.to, one.from];
  }
  return `d.${place}`;
}
/* an element's name, typed in; an empty one is "New element" */
export function rename(doc: CascadingDocument, at: number, text: string): void {
  if (doc.elements[at]) {
    doc.elements[at].name = text.trim() || NEW_ELEMENT;
  }
}
/* the thresholds and whether an element is critical */
export function setKnockout(doc: CascadingDocument, at: number, value: number): void {
  if (doc.elements[at]) {
    doc.elements[at].knockout = percent(value);
  }
}
/* a warning threshold, or none */
export function setWarning(doc: CascadingDocument, at: number, value: number | null): void {
  const element = doc.elements[at];
  if (!element) {
    return;
  }
  if (value === null) {
    delete element.warning;
  } else {
    element.warning = percent(value);
  }
}
/* Marks the element at a place as critical, or not. */
export function setCritical(doc: CascadingDocument, at: number, critical: boolean): void {
  const element = doc.elements[at];
  if (!element) {
    return;
  }
  if (critical) {
    element.critical = true;
  } else {
    delete element.critical;
  }
}
/* the route of the lines of some dependencies, by their places; straight is kept as none */
export function setRoute(doc: CascadingDocument, places: readonly number[], route: CascadingRoute): void {
  for (const at of places) {
    const dependency = doc.dependencies[at];
    if (!dependency) {
      continue;
    }
    if (route === STRAIGHT) {
      delete dependency.route;
    } else {
      dependency.route = route;
    }
  }
}
/* pressing the circle of an element's state: critical where it was not, and no longer where it was */
export function toggleCritical(doc: CascadingDocument, at: number): string {
  setCritical(doc, at, !doc.elements[at]?.critical);
  return `e.${at}`;
}

/* every element of a graph, as Select All selects it */
export const elementsOf = (doc: DeepReadonly<CascadingDocument>): string[] => [
  ...doc.elements.map((_, at) => `e.${at}`),
  ...doc.dependencies.map((_, at) => `d.${at}`),
];
/* the id of an element or dependency the page names, as a collaboration knows it, and the other way round */
export function idOfElement(doc: DeepReadonly<CascadingDocument>, element: string): string | undefined {
  const [what, place] = element.split('.');
  return what === 'e'
    ? doc.elements[Number(place)]?.id
    : what === 'd'
      ? doc.dependencies[Number(place)]?.id
      : undefined;
}
/* The element of the drawing an id is of, an element or a dependency, or nothing where there is none. */
export function elementOfId(doc: DeepReadonly<CascadingDocument>, id: string): string | undefined {
  const element = elementAt(doc, id);
  if (element >= 0) {
    return `e.${element}`;
  }
  const dependency = doc.dependencies.findIndex(one => one.id === id);
  return dependency >= 0 ? `d.${dependency}` : undefined;
}

/* What is wrong with a graph that its file still reads as: each a warning at what it is about, as the rest of the graph
   still draws and its states are worked out without it. An id two of them have; a dependency that names no element,
   an element itself, or the same two as one before it; and a warning threshold at or below the knockout threshold of
   an element that is not critical, so that it is never yellow. */
export interface Finding {
  code: string;
  element: string;
  message: string;
}
/* The findings of a cascading dependency graph: ids that are missing or twice, and dependencies that lead nowhere. */
export function findingsOf(doc: DeepReadonly<CascadingDocument>): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const ided = (id: string, element: string): void => {
    if (seen.has(id)) {
      findings.push({
        code: 'cascade.duplicate-id',
        element,
        message: `The id '${id}' is declared more than once, which makes every reference to it ambiguous.`,
      });
    } else {
      seen.add(id);
    }
  };
  doc.elements.forEach((element, at) => {
    ided(element.id, `e.${at}`);
  });
  doc.dependencies.forEach((one, at) => {
    ided(one.id, `d.${at}`);
  });
  const pairs = new Set<string>();
  doc.dependencies.forEach((one, at) => {
    for (const end of [one.from, one.to]) {
      if (elementAt(doc, end) < 0) {
        findings.push({
          code: 'cascade.dangling-dependency',
          element: `d.${at}`,
          message: `A dependency names '${end}', and no element with that id is in this graph.`,
        });
      }
    }
    if (one.from === one.to) {
      findings.push({
        code: 'cascade.self-dependency',
        element: `d.${at}`,
        message: `'${one.from}' is declared to depend on itself, which counts for nothing.`,
      });
    }
    const pair = `${one.from}\u0000${one.to}`;
    if (pairs.has(pair)) {
      findings.push({
        code: 'cascade.duplicate-dependency',
        element: `d.${at}`,
        message: `'${one.to}' depends on '${one.from}' more than once; it counts as one input.`,
      });
    }
    pairs.add(pair);
  });
  doc.elements.forEach((element, at) => {
    if (!element.critical && element.warning !== undefined && element.warning <= element.knockout) {
      findings.push({
        code: 'cascade.warning-below-knockout',
        element: `e.${at}`,
        message: `'${element.name}' warns at ${element.warning}%, which is not above its knockout threshold of ${element.knockout}%, so it is never yellow.`,
      });
    }
  });
  return findings;
}
