/* What a person does to a causal loop diagram, with the Toolbox, the Properties and the context menus: each changes a
   document and answers the element to mark afterwards ("v.2" a variable, "o.0" a loop, "" nothing). A variable and a
   loop get an id when they are made, by which the changes of several people are told apart while the diagram is shared
   (spec 102). Nothing here draws. */
import { newShortGuid, type DeepReadonly, type Point } from '../../../../client/common/tool/kit';
import type { CausalLink, CausalLoopDocument } from '../tools-document';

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

/* the place below everything there is, where something added without a place goes */
export const below = (doc: DeepReadonly<CausalLoopDocument>): Point => ({
  x: 0,
  y: Math.max(-60, ...doc.variables.map(variable => variable.y), ...doc.loops.map(loop => loop.y)) + 70,
});

/* the id of the variable or loop an element names, as a collaboration knows it */
export function idOfElement(doc: DeepReadonly<CausalLoopDocument>, element: string): string | undefined {
  const [what, place] = element.split('.');
  const at = Number(place);
  return what === 'v' ? doc.variables[at]?.id : what === 'o' ? doc.loops[at]?.id : undefined;
}
/* the element of the variable or loop of an id */
export function elementOfId(doc: DeepReadonly<CausalLoopDocument>, id: string): string | undefined {
  const variable = doc.variables.findIndex(one => one.id === id);
  if (variable >= 0) return `v.${variable}`;
  const loop = doc.loops.findIndex(one => one.id === id);
  return loop >= 0 ? `o.${loop}` : undefined;
}
