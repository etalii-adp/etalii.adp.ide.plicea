/* What changes a technology radar, and what it says of a place along its curve, and the times to the plateau, as the canvas, the Properties
   and the agent say them. */
import type { HypeCycleDocument, HypeTrend, Plateau } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nth } from '../../../../../core/platform/present';

/* the phases, each with where along the curve it ends */
export const PHASES: Array<[name: string, to: number]> = [
  ['Innovation trigger', 12],
  ['Peak of inflated expectations', 32],
  ['Trough of disillusionment', 54],
  ['Slope of enlightenment', 78],
  ['Plateau of productivity', 100],
];

export const phaseOf = (at: number): string => (PHASES.find(phase => at <= phase[1]) ?? nth(PHASES, 4))[0];

/* the colour of each time to the plateau */
export const PLATEAUS: Array<[plateau: Plateau, colour: string]> = [
  ['under 2 years', 'green'],
  ['2 to 5 years', 'blue'],
  ['5 to 10 years', 'yellow'],
  ['over 10 years', 'purple'],
  ['obsolete before', 'red'],
];

/* adds a trend and says its place; it is known by its id while others add one of the same name */
export const addTrend = (doc: HypeCycleDocument, trend: HypeTrend): number =>
  doc.trends.push({ id: newShortGuid(), ...trend }) - 1;
/* takes a trend away */
export function removeTrend(doc: HypeCycleDocument, at: number): void {
  doc.trends.splice(at, 1);
}
