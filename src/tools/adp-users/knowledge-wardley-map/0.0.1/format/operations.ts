/* What changes a Wardley map beyond one of its keys, as the canvas, the Properties and the agent do it. */
import type { WardleyComponent, WardleyDocument } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nth } from '../../../../../core/platform/present';

/* the stages of evolution, each a quarter of the way */
export const STAGES = ['Genesis', 'Custom built', 'Product and rental', 'Commodity and utility'];

export const stageOf = (evolution: number): string => nth(STAGES, Math.min(3, Math.max(0, Math.floor(evolution * 4))));

/* takes a component away, with what it needs and what needs it; the places of the others after it move up */
export function removeComponent(doc: WardleyDocument, at: number): void {
  doc.components.splice(at, 1);
  doc.needs = doc.needs
    .filter(need => need[0] !== at && need[1] !== at)
    .map(need => [need[0] - (need[0] > at ? 1 : 0), need[1] - (need[1] > at ? 1 : 0)]);
}

/* adds a component and says its place; it is known by its id while others add one of the same name */
export const addComponent = (doc: WardleyDocument, component: WardleyComponent): number =>
  doc.components.push({ id: newShortGuid(), ...component }) - 1;

/* whether a line joins two components, whichever of them needs the other */
export const joined = (doc: WardleyDocument, one: number, other: number): boolean =>
  doc.needs.some(([a, b]) => (a === one && b === other) || (a === other && b === one));
/* one component needs another */
export function addNeed(doc: WardleyDocument, one: number, other: number): void {
  if (one !== other && !joined(doc, one, other)) {
    doc.needs.push([one, other]);
  }
}
/* one component needs another no longer; says whether it did */
export function removeNeed(doc: WardleyDocument, one: number, other: number): boolean {
  const left = doc.needs.filter(([a, b]) => !(a === one && b === other));
  const did = left.length < doc.needs.length;
  doc.needs = left;
  return did;
}
