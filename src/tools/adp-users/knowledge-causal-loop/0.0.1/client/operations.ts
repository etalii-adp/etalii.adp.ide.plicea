/* What a person does to a causal loop diagram, with the Toolbox, the Properties and the context menus: each changes a
   document and answers the element to mark afterwards ("v.2" a variable, "o.0" a loop, "" nothing). A variable and a
   loop get an id when they are made, by which the changes of several people are told apart while the diagram is shared
   (spec 102). Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { CausalLink, CausalLoopDocument } from '../document';
import { newLoopsId } from './scenarios/scenarios';
import { nth } from '../../../../../core/platform/present';

/* what a person says of what is better for a variable, its external pressure and the scenarios of the diagram, which
   the agent does too, are in scenarios.ts, which imports nothing of a page */
export {
  newLoopsId,
  INSPECTS,
  INSPECT_LABELS,
  IMPACTS,
  impactText,
  pressureWithin,
  originating,
  selectedScenario,
  effectiveOf,
  shownOf,
} from './scenarios/scenarios';
export {
  changeInScenario,
  tidyScenarios,
  type ScenarioDelta,
  deltaText,
  deltasOf,
  revertDelta,
} from './scenarios/scenario-deltas';
export {
  setScenarioPressure,
  setScenarioImpact,
  setScenarioLink,
  inspectionOf,
  pressureOf,
  impactOf,
  setInspection,
  setPressure,
  setImpact,
  addScenario,
  renameScenario,
  removeScenario,
  selectScenario,
  everythingOf,
} from './scenarios/scenario-edits';

/* a new variable at a place */
export function addVariable(doc: CausalLoopDocument, place: Point, name = 'New variable'): string {
  return `v.${doc.variables.push({ id: newLoopsId(), name, x: place.x, y: place.y }) - 1}`;
}
/* a new loop of a type at a place */
export function addLoop(doc: CausalLoopDocument, type: 'R' | 'B', place: Point): string {
  const name = type === 'R' ? 'Reinforcing' : 'Balancing';
  return `o.${doc.loops.push({ id: newLoopsId(), name, type, x: place.x, y: place.y }) - 1}`;
}
/* takes a variable away, with every link from or to it; the places of the others after it move up */
export function removeVariable(doc: CausalLoopDocument, at: number): string {
  doc.variables.splice(at, 1);
  doc.links = doc.links
    .filter(link => link.from !== at && link.to !== at)
    .map(link => ({ ...link, from: link.from - (link.from > at ? 1 : 0), to: link.to - (link.to > at ? 1 : 0) }));
  return '';
}
/* Takes away the loop at a place. */
export function removeLoop(doc: CausalLoopDocument, at: number): string {
  doc.loops.splice(at, 1);
  return '';
}
/* what one variable does to another: raises it (+), lowers it (-), or nothing (null), which takes the link away */
export function setCause(doc: CausalLoopDocument, from: number, to: number, sign: CausalLink['sign'] | null): void {
  const found = doc.links.find(link => link.from === from && link.to === to);
  if (!sign) {
    doc.links = doc.links.filter(link => link !== found);
  } else if (found) {
    found.sign = sign;
  } else {
    doc.links.push({ from, to, sign });
  }
}

/* moves a variable or the mark of a loop by as far as it was dragged */
export function moveElement(doc: CausalLoopDocument, element: string, dx: number, dy: number): void {
  const [what, place] = element.split('.');
  const found = what === 'v' ? doc.variables[Number(place)] : what === 'o' ? doc.loops[Number(place)] : undefined;
  if (!found) {
    return;
  }
  found.x += Math.round(dx);
  found.y += Math.round(dy);
}
/* Takes several elements away at once: the arrows first, then the loops, then the variables with every arrow from or
   to them, each from the last place to the first so that the places of the others stay what they named. */
export function removeElements(doc: CausalLoopDocument, elements: readonly string[]): string {
  const places = (what: string): number[] =>
    elements
      .filter(element => element.startsWith(what + '.'))
      .map(element => Number(element.slice(2)))
      .sort((a, b) => b - a);
  for (const at of places('l')) {
    doc.links.splice(at, 1);
  }
  for (const at of places('o')) {
    removeLoop(doc, at);
  }
  for (const at of places('v')) {
    removeVariable(doc, at);
  }
  return '';
}
/* Makes the arrow from one variable to another, or leads the one at a place (was) there instead; a variable leads to
   itself by no arrow, and to another by one at most. Answers the place of the arrow, or -1 where there is none. */
export function setEnd(doc: CausalLoopDocument, was: number | undefined, from: number, to: number): number {
  if (from === to || !doc.variables[from] || !doc.variables[to]) {
    return was ?? -1;
  }
  const found = doc.links.findIndex(link => link.from === from && link.to === to);
  if (found >= 0) {
    return found;
  }
  if (was !== undefined && doc.links[was]) {
    doc.links[was].from = from;
    doc.links[was].to = to;
    return was;
  }
  return doc.links.push({ from, to, sign: '+' }) - 1;
}
/* every element of a diagram, as Select All selects it */
export const elementsOf = (doc: DeepReadonly<CausalLoopDocument>): string[] => [
  ...doc.variables.map((_, at) => `v.${at}`),
  ...doc.loops.map((_, at) => `o.${at}`),
  ...doc.links.map((_, at) => `l.${at}`),
];

/* the place below everything there is, where something added without a place goes */
export const below = (doc: DeepReadonly<CausalLoopDocument>): Point => ({
  x: 0,
  y: Math.max(-60, ...doc.variables.map(variable => variable.y), ...doc.loops.map(loop => loop.y)) + 70,
});

/* the id of the variable, loop or arrow an element names, as a collaboration knows it: an arrow by the ids of the two
   variables it joins */
export function idOfElement(doc: DeepReadonly<CausalLoopDocument>, element: string): string | undefined {
  const [what, place] = element.split('.');
  const at = Number(place);
  if (what === 'l') {
    const link = doc.links[at];
    const [from, to] = link ? [doc.variables[link.from]?.id, doc.variables[link.to]?.id] : [];
    return from && to ? `${from}.${to}` : undefined;
  }
  return what === 'v' ? doc.variables[at]?.id : what === 'o' ? doc.loops[at]?.id : undefined;
}
/* the element of the variable, loop or arrow of an id */
export function elementOfId(doc: DeepReadonly<CausalLoopDocument>, id: string): string | undefined {
  const variable = doc.variables.findIndex(one => one.id === id);
  if (variable >= 0) {
    return `v.${variable}`;
  }
  const loop = doc.loops.findIndex(one => one.id === id);
  if (loop >= 0) {
    return `o.${loop}`;
  }
  const [from, to] = id.split('.');
  const link = doc.links.findIndex(one => doc.variables[one.from]?.id === from && doc.variables[one.to]?.id === to);
  return link >= 0 ? `l.${link}` : undefined;
}

/* Says which cycle of the arrows a loop is: the variables it runs through, by their places in the order the arrows
   run; none says nothing. A variable of it without an id gets one, by which the loop keeps it. */
export function setLoopCycle(doc: CausalLoopDocument, at: number, cycle: readonly number[] | null): string {
  const loop = doc.loops[at];
  if (!loop) {
    return '';
  }
  if (!cycle?.length) {
    delete loop.members;
  } else {
    loop.members = cycle.map(place => {
      const variable = nth(doc.variables, place);
      return (variable.id ??= newLoopsId());
    });
  }
  return `o.${at}`;
}
/* bends an arrow to the other side than the tool bends it by itself, or back */
export function flipCurve(doc: CausalLoopDocument, at: number): string {
  const link = doc.links[at];
  if (!link) {
    return '';
  }
  link.flipped = !link.flipped || undefined;
  return `l.${at}`;
}
/* why an arrow cannot be turned round: the variables have an arrow the other way already */
export const unturnable = (doc: DeepReadonly<CausalLoopDocument>, at: number): string | null => {
  const link = doc.links[at];
  return link && doc.links.some(other => other.from === link.to && other.to === link.from)
    ? 'An arrow already leads the other way between these variables.'
    : null;
};
/* turns an arrow round: what it led from, it now leads to, with the same effect */
export function invertLink(doc: CausalLoopDocument, at: number): string {
  const link = doc.links[at];
  if (!link || unturnable(doc, at)) {
    return `l.${at}`;
  }
  [link.from, link.to] = [link.to, link.from];
  return `l.${at}`;
}
/* turns what an arrow does round: one that raises what it leads to lowers it, and the other way */
export function invertSign(doc: CausalLoopDocument, at: number): string {
  const link = doc.links[at];
  if (link) {
    link.sign = link.sign === '+' ? '-' : '+';
  }
  return `l.${at}`;
}
