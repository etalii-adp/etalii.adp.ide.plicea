/* What a person does to a causal loop diagram, with the Toolbox, the Properties and the context menus: each changes a
   document and answers the element to mark afterwards ("v.2" a variable, "o.0" a loop, "" nothing). A variable and a
   loop get an id when they are made, by which the changes of several people are told apart while the diagram is shared
   (spec 102). Nothing here draws. */
import { newShortGuid, type DeepReadonly, type Point } from '../../../../core/client/common/tool/kit';
import type {
  CausalLink,
  CausalLoopDocument,
  CausalScenario,
  CausalScenarioValue,
  CausalVariable,
  Inspection,
} from '../document';

/* how many characters the id of a variable or a loop has */
const ID_LENGTH = 12;
export const newLoopsId = (): string => newShortGuid().slice(-ID_LENGTH);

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
export function removeLoop(doc: CausalLoopDocument, at: number): string {
  doc.loops.splice(at, 1);
  return '';
}
/* what one variable does to another: raises it (+), lowers it (-), or nothing (null), which takes the link away */
export function setCause(doc: CausalLoopDocument, from: number, to: number, sign: CausalLink['sign'] | null): void {
  const found = doc.links.find(link => link.from === from && link.to === to);
  if (!sign) doc.links = doc.links.filter(link => link !== found);
  else if (found) found.sign = sign;
  else doc.links.push({ from, to, sign });
}

/* moves a variable or the mark of a loop by as far as it was dragged */
export function moveElement(doc: CausalLoopDocument, element: string, dx: number, dy: number): void {
  const [what, place] = element.split('.');
  const found = what === 'v' ? doc.variables[Number(place)] : what === 'o' ? doc.loops[Number(place)] : undefined;
  if (!found) return;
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
  for (const at of places('l')) doc.links.splice(at, 1);
  for (const at of places('o')) removeLoop(doc, at);
  for (const at of places('v')) removeVariable(doc, at);
  return '';
}
/* Makes the arrow from one variable to another, or leads the one at a place (was) there instead; a variable leads to
   itself by no arrow, and to another by one at most. Answers the place of the arrow, or -1 where there is none. */
export function setEnd(doc: CausalLoopDocument, was: number | undefined, from: number, to: number): number {
  if (from === to || !doc.variables[from] || !doc.variables[to]) return was ?? -1;
  const found = doc.links.findIndex(link => link.from === from && link.to === to);
  if (found >= 0) return found;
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
  if (variable >= 0) return `v.${variable}`;
  const loop = doc.loops.findIndex(one => one.id === id);
  if (loop >= 0) return `o.${loop}`;
  const [from, to] = id.split('.');
  const link = doc.links.findIndex(one => doc.variables[one.from]?.id === from && doc.variables[one.to]?.id === to);
  return link >= 0 ? `l.${link}` : undefined;
}

/* Says which cycle of the arrows a loop is: the variables it runs through, by their places in the order the arrows
   run; none says nothing. A variable of it without an id gets one, by which the loop keeps it. */
export function setLoopCycle(doc: CausalLoopDocument, at: number, cycle: readonly number[] | null): string {
  const loop = doc.loops[at];
  if (!loop) return '';
  if (!cycle?.length) delete loop.members;
  else
    loop.members = cycle.map(place => {
      const variable = doc.variables[place];
      return (variable.id ??= newLoopsId());
    });
  return `o.${at}`;
}
/* bends an arrow to the other side than the tool bends it by itself, or back */
export function flipCurve(doc: CausalLoopDocument, at: number): string {
  const link = doc.links[at];
  if (!link) return '';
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
  if (!link || unturnable(doc, at)) return `l.${at}`;
  [link.from, link.to] = [link.to, link.from];
  return `l.${at}`;
}
/* turns what an arrow does round: one that raises what it leads to lowers it, and the other way */
export function invertSign(doc: CausalLoopDocument, at: number): string {
  const link = doc.links[at];
  if (link) link.sign = link.sign === '+' ? '-' : '+';
  return `l.${at}`;
}

/* ---- Inspection, external pressure and scenarios --------------------------------------------------------------- */

/* what may be said of what is better for a variable, in the order the Properties offer it */
export const INSPECTS = ['neutral', 'full', 'empty', 'middle'] as const satisfies readonly Inspection[];
/* what each of them is called */
export const INSPECT_LABELS: Record<Inspection, string> = {
  neutral: 'Neutral',
  full: 'Full is better',
  empty: 'Empty is better',
  middle: 'Middle is better',
};
/* the factors a scenario's Impact steps through, and how one of them is said */
export const IMPACTS = [-10, -5, -3, -2, 1, 2, 3, 5, 10] as const;
export const impactText = (factor: number): string => (factor === 1 ? '1' : factor > 0 ? `+${factor}x` : `${factor}x`);

/* the variables that originate: those with outputs and without any inputs, whose external pressure a diagram holds */
export const originating = (doc: DeepReadonly<CausalLoopDocument>): number[] =>
  doc.variables.map((_, at) => at).filter(at => !doc.links.some(link => link.to === at));

/* the scenario that is selected, or nothing where None is selected or the diagram holds no scenario */
export const selectedScenario = (doc: DeepReadonly<CausalLoopDocument>): DeepReadonly<CausalScenario> | undefined =>
  doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;

/* what is better for a variable: what it says, or neutral where it says none */
export const inspectionOf = (variable: CausalVariable | undefined): Inspection => variable?.inspect ?? 'neutral';

/* the value a variable starts with: the selected scenario's overwrite of it, or its own, or one half */
export function pressureOf(doc: DeepReadonly<CausalLoopDocument>, at: number): number {
  const variable = doc.variables[at];
  if (!variable) return 0.5;
  const overwrite = selectedScenario(doc)?.values?.find(one => one.variable === variable.id);
  return overwrite?.pressure ?? variable.pressure ?? 0.5;
}
/* the factor a variable's outgoing influence is multiplied with in the selected scenario: 1 where it is none */
export function impactOf(doc: DeepReadonly<CausalLoopDocument>, at: number): number {
  const variable = doc.variables[at];
  const overwrite = variable && selectedScenario(doc)?.values?.find(one => one.variable === variable.id);
  return overwrite?.impact ?? 1;
}

/* what is better for a variable: neutral takes the saying away again, the others keep it */
export function setInspection(doc: CausalLoopDocument, at: number, inspect: Inspection): void {
  const variable = doc.variables[at];
  if (!variable) return;
  if (inspect === 'neutral') delete variable.inspect;
  else variable.inspect = inspect;
}
/* the overwrite a scenario holds of a variable, made where there is none yet; the variable gets an id to be known by */
function overwriteOf(doc: CausalLoopDocument, at: number): CausalScenarioValue | undefined {
  const scenario = doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;
  const variable = doc.variables[at];
  if (!scenario || !variable) return undefined;
  const id = (variable.id ??= newLoopsId());
  const values = (scenario.values ??= []);
  let found = values.find(one => one.variable === id);
  if (!found) values.push((found = { variable: id }));
  return found;
}
/* the value a variable starts with, told: where a scenario is selected it overwrites the diagram's own value, and
   where None is selected the diagram's own value is what it is */
export function setPressure(doc: CausalLoopDocument, at: number, pressure: number): void {
  const within = Math.min(1, Math.max(0, Math.round(pressure / 0.05) * 0.05));
  const overwrite = overwriteOf(doc, at);
  if (overwrite) overwrite.pressure = within;
  else if (doc.variables[at]) doc.variables[at].pressure = within;
}
/* the factor a variable's outgoing influence is multiplied with in the selected scenario; 1 takes it away again */
export function setImpact(doc: CausalLoopDocument, at: number, factor: number): void {
  const overwrite = overwriteOf(doc, at);
  if (!overwrite) return;
  if (factor === 1) delete overwrite.impact;
  else overwrite.impact = factor;
}
/* a new scenario, named without one already having that name */
export function addScenario(doc: CausalLoopDocument, name = 'New scenario'): void {
  const scenarios = (doc.scenarios ??= []);
  let said = name;
  for (let at = 2; scenarios.some(one => one.name === said); at++) said = `${name} ${at}`;
  scenarios.push({ id: newLoopsId(), name: said, values: [] });
}
/* what a scenario is called anew, keeping its name the one no other scenario has */
export function renameScenario(doc: CausalLoopDocument, id: string, name: string): void {
  const scenarios = doc.scenarios ?? [];
  const scenario = scenarios.find(one => one.id === id);
  if (!scenario) return;
  const said = name.trim() || scenario.name;
  let named = said;
  for (let at = 2; scenarios.some(one => one.id !== id && one.name === named); at++) named = `${said} ${at}`;
  scenario.name = named;
}
/* takes a scenario away, with its overwrites; where it was the one that is selected, None is selected */
export function removeScenario(doc: CausalLoopDocument, id: string): void {
  doc.scenarios = doc.scenarios?.filter(one => one.id !== id);
  if (!doc.scenarios?.length) delete doc.scenarios;
  if (doc.scenario === id) delete doc.scenario;
}
/* which scenario is selected: its id, or nothing for None, where the diagram's own values are what a person changes */
export function selectScenario(doc: CausalLoopDocument, id: string): void {
  if (id && !doc.scenarios?.some(one => one.id === id)) return;
  if (id) doc.scenario = id;
  else delete doc.scenario;
}
