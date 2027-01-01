/* What changes a diagram of steps, as plain functions: the diagram on the page, the Toolbox, the Properties and the
   agent's functions make every change with these, so that all of them do the same. An element is named by its place:
   n.<step>, and e.<arrow>. */
import { drop } from '../../../../../core/platform/drop';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nonEmpty, nth } from '../../../../../core/platform/present';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { FlowDocument, Step, StepKind } from './document';

export const stepElement = (at: number): string => `n.${at}`;
export const arrowElement = (at: number): string => `e.${at}`;
const placeIn = (element: string, what: string, count: number): number | undefined => {
  const [sort, at] = element.split('.');
  return sort === what && Number(at) < count ? Number(at) : undefined;
};
/** The place of the step, or of the arrow, an element names; undefined where it names none. */
export const stepAt = (doc: DeepReadonly<FlowDocument>, element: string): number | undefined =>
  placeIn(element, 'n', doc.nodes.length);
export const arrowAt = (doc: DeepReadonly<FlowDocument>, element: string): number | undefined =>
  placeIn(element, 'e', doc.edges.length);

/** What the others know a step by: its id, or its name where it has none. */
export const keyOfStep = (step: DeepReadonly<Step> | undefined): string | undefined => step && (step.id ?? step.n);
/** Every element, with what it is known by once somebody else changed the diagram. */
export const elementsOf = (doc: DeepReadonly<FlowDocument>): Array<[element: string, known: string]> => [
  ...doc.nodes.map((step, at): [string, string] => [stepElement(at), `n ${keyOfStep(step)}`]),
  ...doc.edges.map(([from, to], at): [string, string] => [
    arrowElement(at),
    `e ${keyOfStep(doc.nodes[from])} > ${keyOfStep(doc.nodes[to])}`,
  ]),
];

/** The nearest free place of the grid at a column, from a row down. */
export function freePlace(doc: DeepReadonly<FlowDocument>, x: number, y: number): { x: number; y: number } {
  const taken = (row: number): boolean =>
    doc.nodes.some(step => Math.abs(step.x - x) < 0.8 && Math.abs(step.y - row) < 0.6);
  let row = y;
  while (taken(row)) {
    row++;
  }
  return { x, y: row };
}
/** Adds a step of a type at a place of the grid, or behind another step with an arrow from it, and answers its place;
    without either it goes behind the last one. */
export function addStep(
  doc: FlowDocument,
  type: StepKind,
  says: { name?: string; at?: { x: number; y: number }; after?: number | undefined } = {},
): number {
  const after = says.at ? undefined : (says.after ?? (doc.nodes.length ? doc.nodes.length - 1 : undefined));
  const before = after === undefined ? undefined : nth(doc.nodes, after);
  const place = says.at ?? (before ? { x: before.x + 1, y: before.y } : { x: 0, y: 0 });
  const made = doc.nodes.length;
  doc.nodes.push({
    id: newShortGuid(),
    n: nonEmpty(says.name?.trim()) ?? `New ${type.toLowerCase()}`,
    t: type,
    ...freePlace(doc, Math.max(0, place.x), Math.max(0, place.y)),
  });
  if (after !== undefined) {
    connect(doc, after, made);
  }
  return made;
}
/** What can be said of a step; an empty text, or a number that is none, takes what was said away. */
export interface StepChange {
  name?: string;
  type?: StepKind;
  about?: string;
  onError?: string;
  retries?: number | undefined;
  timeout?: string;
  mark?: Step['f'] | '';
}
/** Says something else of a step, and leaves what is not given as it is. */
export function setStep(doc: FlowDocument, at: number, change: StepChange): void {
  const step = nth(doc.nodes, at);
  step.n = nonEmpty(change.name?.trim()) ?? step.n;
  step.t = change.type ?? step.t;
  const said = {
    about: change.about?.trim(),
    onError: change.onError?.trim(),
    timeout: change.timeout?.trim(),
    retries: change.retries,
    f: change.mark,
  };
  const given = { ...said, ...('retries' in change ? {} : { retries: step.retries }) };
  const keep = <K extends 'about' | 'onError' | 'timeout' | 'retries' | 'f'>(key: K, value: Step[K] | ''): void => {
    if (value === '' || value === undefined) {
      drop(step, key);
    } else {
      step[key] = value;
    }
  };
  keep('about', given.about ?? step.about);
  keep('onError', given.onError ?? step.onError);
  keep('timeout', given.timeout ?? step.timeout);
  keep('retries', given.retries);
  keep('f', given.f ?? step.f);
}

/** Draws an arrow from one step to another, or leads the one that was there; answers its place. One from a step to
    itself, and a second between the same two, is not drawn: undefined. */
export function connect(doc: FlowDocument, from: number, to: number, was?: number): number | undefined {
  const there = doc.edges.findIndex(([one, other], at) => at !== was && one === from && other === to);
  if (from === to || there >= 0 || !doc.nodes[from] || !doc.nodes[to]) {
    return undefined;
  }
  if (was !== undefined && doc.edges[was]) {
    doc.edges[was] = [from, to];
    return was;
  }
  return doc.edges.push([from, to]) - 1;
}
/** Takes the arrow from one step to another away. */
export function disconnect(doc: FlowDocument, from: number, to: number): void {
  doc.edges = doc.edges.filter(edge => edge[0] !== from || edge[1] !== to);
}
/** Takes steps, with the arrows from and to them, and arrows away. */
export function removeElements(doc: FlowDocument, elements: readonly string[]): void {
  const gone = new Set(elements);
  const places = new Map<number, number>();
  const kept = doc.nodes.filter((_, at) => {
    const stays = !gone.has(stepElement(at));
    if (stays) {
      places.set(at, places.size);
    }
    return stays;
  });
  doc.edges = doc.edges.flatMap(([from, to], at) => {
    const [start, end] = [places.get(from), places.get(to)];
    return gone.has(arrowElement(at)) || start === undefined || end === undefined
      ? []
      : [[start, end] as [number, number]];
  });
  doc.nodes = kept;
}
